import { AppTooltip } from "../../../components/ChartTooltipCard";
import { useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  DESIGN_JOB_STATUS_LABELS, FEATURE_JOB_STATUS_LABELS,
  TRIAGE_JOB_STATUS_LABELS,
} from "../../../api/labels";
import type { PlanKind } from "../../../api/types";
import { PipelineActivityTab } from "../../Pipeline/components/PipelineActivityTab";
import { PipelineModal } from "../../Pipeline/components/PipelineModal";
import type { PipelineTab } from "../../Pipeline/components/PipelineTabsNav";
import type { PipelineModalView } from "../../Pipeline/types/modalView";
import { useJobBucketCounts } from "../../Pipeline/hooks/useJobBucketCounts";
import { usePipelineSummary } from "../../Pipeline/hooks/usePipelineSummary";
import {
  JOB_BUCKET_LABELS, JOB_BUCKET_ORDER, JOB_BUCKET_TOOLTIPS,
  type JobBucket,
} from "../../Pipeline/utils/jobBuckets";
import { PlansModal } from "../../Plans/components/PlansModal";
import type { PlansModalView } from "../../Plans/types/modalView";
import type { PipelineJob } from "../components/CompactJobCard";
import type { PipelineDetailVariant } from "../components/PipelineDetailPanel";
import { PipelineDetailPanel } from "../components/PipelineDetailPanel";
import { PipelineJobsSidebar } from "../components/PipelineJobsSidebar";
import { JobFiltersBar, type StatusOption } from "../../Pipeline/components/JobFiltersBar";

const VALID_TABS: readonly PipelineTab[] = ["triage", "design", "feature", "activity"];

function parseTab(raw: string | null): PipelineTab {
  return VALID_TABS.includes(raw as PipelineTab) ? (raw as PipelineTab) : "triage";
}

const STATUS_OPTIONS_BY_TAB: Record<PipelineTab, StatusOption[]> = {
  triage: Object.entries(TRIAGE_JOB_STATUS_LABELS).map(([value, label]) => ({ value, label })),
  design: Object.entries(DESIGN_JOB_STATUS_LABELS).map(([value, label]) => ({ value, label })),
  feature: Object.entries(FEATURE_JOB_STATUS_LABELS).map(([value, label]) => ({ value, label })),
  activity: [],
};

/** Shape del estado local del dashboard. Cuando `useUrlState=true`, este
 *  shape se derriva de la querystring (`?tab=&service_slug=&status=&job=`).
 *  Cuando `false`, vive en `useState` local — no toca la URL para no
 *  chocar con el estado de la página contenedora (Bugs/FRs). */
interface DashState {
  tab: PipelineTab;
  serviceSlug: string;
  status: string;
  selectedJobId: number | null;
}

const EMPTY_STATE: DashState = {
  tab: "triage", serviceSlug: "", status: "", selectedJobId: null,
};

export interface PipelineViewProps {
  /** `"management"` (default) muestra los botones de acción en el JobDetail
   *  (answer / approve / requeue) — el usuario resuelve el gate humano
   *  desde acá. `"audit"` los oculta — vista de auditoría (branch / commit
   *  / worker), sin acciones. */
  variant?: PipelineDetailVariant;
  /** `true` (default) usa `?tab`/`?service_slug`/`?status`/`?job` en la URL
   *  para el estado. Útil para deep-linking en `/sandbox?view=pipeline`.
   *  `false` mantiene el estado en `useState` local — se usa cuando el
   *  componente vive como tab dentro de otra página (`/bugs`,
   *  `/feature-requests`) para no colisionar con la querystring del
   *  contenedor. */
  useUrlState?: boolean;
  /** Oculta el sub-tab "Actividad" del sidebar. En `/sandbox` la actividad
   *  es útil (audit cross-plan). En las tabs de `/bugs` y
   *  `/feature-requests` es ruido — cada página ya tiene su sección de
   *  actividad / eventos. */
  hideActivityTab?: boolean;
  /** Contenido extra que se renderiza en la misma fila que el `BucketBar`.
   *  Pensado para meter una barra de filtros (`PlansFilters compact`) al
   *  costado de los buckets sin duplicar el chrome del wrapper. */
  filtersSlot?: ReactNode;
  /** Jump-to-job por `plan_id`. Cuando cambia a un id válido, escaneamos
   *  las 3 listas (`useJobBucketCounts` con `limit=200`) buscando un job
   *  con ese `plan_id`; si hay match, cambiamos al sub-tab correspondiente
   *  y auto-seleccionamos. Preferimos la etapa MÁS avanzada (feature >
   *  design > triage) porque ahí vive el gate humano vigente. Sin match:
   *  banner inline "no encontrado". */
  focusPlanId?: number | null;
  /** Restringe los 3 listados del pipeline (triage/design/feature) por el
   *  `plan.kind` server-side (FR MCP #1865). Se hardcodea en `/bugs >
   *  Pipeline` (`"bug"`) y `/feature-requests > Pipeline`
   *  (`"feature_request"`) para que las tabs dejen de mezclar kinds.
   *  Undefined = sin filtro (comportamiento de `/sandbox?view=pipeline`). */
  planKindFilter?: PlanKind;
}

/** Master-detail del pipeline (Triage → Diseño → Feature + Actividad).
 *  Reusado por `/sandbox?view=pipeline` (variant="audit", URL state,
 *  activity visible) y por las tabs "Pipeline" de `/bugs` y
 *  `/feature-requests` (variant="management", state local, sin activity).
 *
 *  Toggle "Con acción humana" filtra client-side las 3 bandejas a los jobs
 *  con gate humano abierto — resuelve el pedido "separar los que requieren
 *  humano del resto" sin cambio de contrato server-side. */
export function PipelineView({
  variant = "management",
  useUrlState = true,
  hideActivityTab = false,
  filtersSlot,
  focusPlanId = null,
  planKindFilter,
}: PipelineViewProps = {}) {
  const qc = useQueryClient();
  const [sp, setSp] = useSearchParams();

  // Estado local (fallback cuando `useUrlState=false`). Cuando la URL
  // manda, no se toca — el efecto `useMemo` de abajo lo mantiene sincro.
  const [localState, setLocalState] = useState<DashState>(EMPTY_STATE);

  const dash: DashState = useMemo(() => {
    if (!useUrlState) return localState;
    const raw = sp.get("job");
    const parsedJob = raw ? Number(raw) : null;
    return {
      tab: parseTab(sp.get("tab")),
      serviceSlug: sp.get("service_slug") ?? "",
      status: sp.get("status") ?? "",
      selectedJobId: parsedJob != null && Number.isFinite(parsedJob) ? parsedJob : null,
    };
  }, [useUrlState, sp, localState]);

  const patchState = useCallback((patch: Partial<DashState>) => {
    if (useUrlState) {
      const params = new URLSearchParams(sp);
      if ("tab" in patch) {
        if (patch.tab === "triage" || patch.tab === undefined) params.delete("tab");
        else params.set("tab", patch.tab);
      }
      if ("serviceSlug" in patch) {
        if (patch.serviceSlug) params.set("service_slug", patch.serviceSlug);
        else params.delete("service_slug");
      }
      if ("status" in patch) {
        if (patch.status) params.set("status", patch.status);
        else params.delete("status");
      }
      if ("selectedJobId" in patch) {
        if (patch.selectedJobId == null) params.delete("job");
        else params.set("job", String(patch.selectedJobId));
      }
      setSp(params, { replace: true });
    } else {
      setLocalState((prev) => ({ ...prev, ...patch }));
    }
  }, [useUrlState, sp, setSp]);

  const handleChangeTab = useCallback((next: PipelineTab) => {
    // Cambiar de tab resetea status (enums difieren) y job (id era del tab
    // anterior). service_slug se preserva.
    patchState({ tab: next, status: "", selectedJobId: null });
  }, [patchState]);

  const handleReload = useCallback(() => {
    qc.invalidateQueries({ queryKey: ["getListarTriageJobs"] });
    qc.invalidateQueries({ queryKey: ["getListarDesignJobs"] });
    qc.invalidateQueries({ queryKey: ["getListarFeatureJobs"] });
    qc.invalidateQueries({ queryKey: ["getListarPlanEvents"] });
  }, [qc]);

  // Snapshot del job seleccionado. El sidebar lo escribe al clickear y el
  // auto-select del primer job de cada tab también.
  const [selection, setSelection] = useState<PipelineJob | null>(null);
  const handleSelectJob = useCallback((entry: PipelineJob) => {
    setSelection(entry);
    patchState({ selectedJobId: entry.job.id });
  }, [patchState]);

  // Sincroniza el snapshot si la URL cambia por afuera (back button, deep-
  // link) o el usuario cambia de tab.
  useEffect(() => {
    if (dash.selectedJobId == null) {
      setSelection(null);
      return;
    }
    if (selection != null && selection.job.id !== dash.selectedJobId) {
      setSelection(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dash.selectedJobId, dash.tab]);

  const [modalView, setModalView] = useState<PipelineModalView>(null);
  const closeModal = useCallback(() => setModalView(null), []);

  // Modal del plan asociado al job — se abre desde el chip clickeable del
  // header y desde el `JobPlanSummary`. Vive acá (y no arriba, en la
  // página) para que el chip funcione igual en /sandbox?view=pipeline (que
  // no tiene su propio PlansModal).
  const [planModalView, setPlanModalView] = useState<PlansModalView>(null);
  const handleOpenPlan = useCallback((planId: number) => {
    setPlanModalView({ kind: "detail", planId });
  }, []);

  // Bucket UX para separar los jobs por "qué necesita esto". Cinco
  // opciones (Todas / En curso / Esperando respuesta / Necesita humano /
  // Terminadas). Estado local — no viaja a URL: es un filtro de vista.
  const [bucket, setBucket] = useState<JobBucket>("all");
  // Counts para bucket bar + tabBadges: endpoint agregado server-side
  // (FR MCP #1876). 1 request en vez del fan-out de 3 con `limit=200`.
  const {
    counts: bucketCounts,
    countsByStage: bucketCountsByStage,
  } = usePipelineSummary(planKindFilter, dash.serviceSlug || undefined);

  // Listas de jobs SOLO para el jump-to-job por `plan_id`. Sin focusPlanId
  // no hace falta el fan-out; el hook queda idle.
  const {
    jobsByStage,
    isLoading: bucketCountsLoading,
  } = useJobBucketCounts(planKindFilter, { enabled: focusPlanId != null });

  // Badges de los sub-tabs (Triage / Diseño / Feature) para el bucket
  // activo. Cuando bucket="all" muestran el total por etapa; cuando
  // bucket="awaiting_answers" muestran cuántos de esos hay en cada etapa.
  const tabBadges = useMemo(() => ({
    triage: bucketCountsByStage.triage[bucket],
    design: bucketCountsByStage.design[bucket],
    feature: bucketCountsByStage.feature[bucket],
  }), [bucketCountsByStage, bucket]);

  // Jump-to-tab por `plan_id`. La barra de búsqueda de Planes empuja el id
  // como prop; escaneamos las 3 listas y saltamos al sub-tab de la etapa más
  // avanzada que tenga match. NO auto-abrimos el JobDetail — el filtro
  // client-side del sidebar (`focusPlanId` prop) reduce la lista al match, y
  // el user decide si drillear. `lastResolvedFocus` corta el loop del efecto:
  // una vez resuelto para un id, no volvemos a patchear estado aunque cambien
  // los arrays (staleTime del hook los refetchea periódicamente).
  const [lastResolvedFocus, setLastResolvedFocus] = useState<number | null>(null);
  const [focusNotFound, setFocusNotFound] = useState<number | null>(null);

  useEffect(() => {
    if (focusPlanId == null) {
      setLastResolvedFocus(null);
      setFocusNotFound(null);
      return;
    }
    if (focusPlanId === lastResolvedFocus) return;
    if (bucketCountsLoading) return;

    // Preferimos la etapa más avanzada: ahí vive el gate humano activo del
    // plan (si tiene feature_job, ése es el que importa; si sólo tiene design,
    // ése; si sólo triage, ése).
    const featureMatch = jobsByStage.feature.some((j) => j.plan_id === focusPlanId);
    if (featureMatch) {
      patchState({ tab: "feature", selectedJobId: null });
      setLastResolvedFocus(focusPlanId);
      setFocusNotFound(null);
      return;
    }
    const designMatch = jobsByStage.design.some((j) => j.plan_id === focusPlanId);
    if (designMatch) {
      patchState({ tab: "design", selectedJobId: null });
      setLastResolvedFocus(focusPlanId);
      setFocusNotFound(null);
      return;
    }
    const triageMatch = jobsByStage.triage.some((j) => j.plan_id === focusPlanId);
    if (triageMatch) {
      patchState({ tab: "triage", selectedJobId: null });
      setLastResolvedFocus(focusPlanId);
      setFocusNotFound(null);
      return;
    }
    setFocusNotFound(focusPlanId);
    setLastResolvedFocus(focusPlanId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusPlanId, bucketCountsLoading, jobsByStage]);

  const isActivity = dash.tab === "activity";
  const showActivityTab = !hideActivityTab;

  // Cuando el hidden-tab se prende y estabamos en activity, caemos a triage.
  useEffect(() => {
    if (!showActivityTab && dash.tab === "activity") {
      patchState({ tab: "triage" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showActivityTab]);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Sin Card wrapper acá: cuando este componente vive como tab de otra
          página (Bugs/FRs) el contenedor YA es Card+CardBody y anidar rompe
          la propagación de altura al detail. En /sandbox el SandboxPage
          agrega el Card afuera. */}
      {!isActivity && focusNotFound != null && (
        <div
          role="status"
          className={
            "flex items-start gap-2 rounded-md px-3 py-2 text-xs "
            + "bg-warning-50 border border-warning-200 text-warning-700"
          }
        >
          <span className="font-semibold">Plan #{focusNotFound}:</span>
          <span>
            no encontramos un job asociado en las últimas 200 corridas de
            triage / diseño / feature. Puede ser un plan sin pipeline auto-fix
            o una corrida vieja fuera del cap.
          </span>
        </div>
      )}
      {!isActivity && (
          <div className="flex flex-col gap-2">
            <JobFiltersBar
              serviceSlug={dash.serviceSlug}
              status={dash.status}
              statusOptions={STATUS_OPTIONS_BY_TAB[dash.tab]}
              onChangeService={(v) => patchState({ serviceSlug: v, selectedJobId: null })}
              onChangeStatus={(v) => patchState({ status: v, selectedJobId: null })}
              onReload={handleReload}
              isFetching={false}
              ariaPrefix="pipeline"
            />
            <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
              <BucketBar
                value={bucket}
                onChange={(next) => {
                  setBucket(next);
                  // Al cambiar de bucket, el job seleccionado puede caer fuera
                  // — soltamos la selección para que el sidebar auto-elija el
                  // primero visible del bucket nuevo.
                  patchState({ selectedJobId: null });
                }}
                counts={bucketCounts}
              />
              {filtersSlot && (
                <div className="ml-auto flex-shrink-0">{filtersSlot}</div>
              )}
            </div>
          </div>
        )}

        <div className="flex-1 min-h-0 flex overflow-hidden">
          <aside
            className={
              "min-h-0 flex flex-col md:w-80 md:flex-none md:border-r md:border-divider px-2 "
              + (dash.selectedJobId != null || isActivity
                ? "hidden md:flex"
                : "flex flex-1")
            }
            aria-label="Bandeja del pipeline"
          >
            <PipelineJobsSidebar
              tab={dash.tab}
              onChangeTab={handleChangeTab}
              serviceSlug={dash.serviceSlug}
              status={dash.status}
              selectedJobId={dash.selectedJobId}
              onSelectJob={handleSelectJob}
              bucket={bucket}
              showActivityTab={showActivityTab}
              tabBadges={tabBadges}
              planKindFilter={planKindFilter}
              focusPlanId={focusPlanId}
            />
          </aside>

          <div
            key={`${dash.tab}-${dash.selectedJobId ?? "empty"}`}
            className={
              "flex-1 min-w-0 min-h-0 sandbox-detail-enter px-2 "
              + (dash.selectedJobId == null && !isActivity ? "hidden md:flex md:flex-col" : "flex flex-col")
            }
          >
            {isActivity ? (
              <PipelineActivityTab />
            ) : (
              <PipelineDetailPanel
                selection={selection}
                onClose={() => patchState({ selectedJobId: null })}
                onOpenAction={(view) => setModalView(view)}
                onOpenPlan={handleOpenPlan}
                variant={variant}
              />
            )}
          </div>
        </div>

      <PipelineModal
        view={modalView}
        onClose={closeModal}
        onSetView={(next) => setModalView(next)}
      />

      <PlansModal
        view={planModalView}
        onClose={() => setPlanModalView(null)}
        onSetView={(next) => setPlanModalView(next)}
      />
    </div>
  );
}

/** Segmented control de los 5 buckets con badge de count por bucket. Wrap
 *  en flex — se degrada a dos líneas en pantallas estrechas sin perder la
 *  selección visual. Counts cross-etapa (triage + design + feature) via
 *  `usePipelineSummary` — GROUP BY server-side (FR MCP #1876). */
function BucketBar({
  value, onChange, counts,
}: {
  value: JobBucket;
  onChange: (next: JobBucket) => void;
  counts: Record<JobBucket, number>;
}) {
  return (
    <div
      role="tablist"
      aria-label="Bucket del pipeline por status"
      className="flex flex-wrap items-center gap-1"
    >
      {JOB_BUCKET_ORDER.map((b) => {
        const active = value === b;
        const count = counts[b];
        return (
          <AppTooltip
            key={b}
            variant="action"
            title={JOB_BUCKET_TOOLTIPS[b]}
          >
            <button
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(b)}
              className={
                "px-2.5 py-1 rounded-md text-xs transition inline-flex items-center gap-1.5 " + (
                  active
                    ? "bg-primary/10 text-primary font-medium"
                    : "text-default-500 hover:text-foreground hover:bg-default-100"
                )
              }
            >
              {JOB_BUCKET_LABELS[b]}
              <span
                className={
                  "inline-flex items-center justify-center min-w-[1.25rem] h-4 "
                  + "px-1 rounded-full text-[10px] font-semibold tabular-nums "
                  + (active
                    ? "bg-primary/15 text-primary"
                    : "bg-default-100 text-default-600")
                }
                aria-label={`${count} items`}
              >
                {count}
              </span>
            </button>
          </AppTooltip>
        );
      })}
    </div>
  );
}
