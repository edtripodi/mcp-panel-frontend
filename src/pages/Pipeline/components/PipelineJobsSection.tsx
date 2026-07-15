import { useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  DESIGN_JOB_STATUS_LABELS, FEATURE_JOB_STATUS_LABELS,
  TRIAGE_JOB_STATUS_LABELS,
} from "../../../api/labels";
import type { PlanKind } from "../../../api/types";
import {
  ViewModeSwitch, parseViewMode, readStoredViewMode, writeStoredViewMode,
  type ViewMode,
} from "../../../components/ViewModeSwitch";
import type { PipelineJob } from "../../Sandbox/components/CompactJobCard";
import type { PipelineDetailVariant } from "../../Sandbox/components/PipelineDetailPanel";
import type { PipelineStage } from "../hooks/useJobBucketCounts";
import { usePipelineJobsList } from "../hooks/usePipelineJobsList";
import { usePipelineSummary } from "../hooks/usePipelineSummary";
import type { PipelineModalView } from "../types/modalView";
import { JOB_BUCKET_ORDER, type JobBucket } from "../utils/jobBuckets";
import { JobFiltersBar, type StatusOption } from "./JobFiltersBar";
import { PipelineJobDetailModal } from "./PipelineJobDetailModal";
import { PipelineJobsBucketFilter } from "./PipelineJobsBucketFilter";
import { PipelineJobsCards } from "./PipelineJobsCards";
import { PipelineJobsTable } from "./PipelineJobsTable";
import { PipelineModal } from "./PipelineModal";
import { PipelineStageTabs } from "./PipelineStageTabs";

const VALID_STAGES: readonly PipelineStage[] = ["triage", "design", "feature"];
const VALID_BUCKETS = new Set<JobBucket>(JOB_BUCKET_ORDER);

const STATUS_OPTIONS_BY_STAGE: Record<PipelineStage, StatusOption[]> = {
  triage: Object.entries(TRIAGE_JOB_STATUS_LABELS).map(([value, label]) => ({ value, label })),
  design: Object.entries(DESIGN_JOB_STATUS_LABELS).map(([value, label]) => ({ value, label })),
  feature: Object.entries(FEATURE_JOB_STATUS_LABELS).map(([value, label]) => ({ value, label })),
};

function parseStage(raw: string | null): PipelineStage {
  return VALID_STAGES.includes(raw as PipelineStage)
    ? (raw as PipelineStage)
    : "triage";
}

/** Default del filtro de bucket en las tabs Pipeline embebidas: caemos en
 *  "Esperando respuesta" porque ése es el bucket donde el user tiene que
 *  actuar primero (gates humanos abiertos). "Todas" queda como opt-in. */
const DEFAULT_BUCKET: JobBucket = "awaiting_answers";

function parseBucket(raw: string | null): JobBucket {
  return raw && VALID_BUCKETS.has(raw as JobBucket)
    ? (raw as JobBucket)
    : DEFAULT_BUCKET;
}

export interface PipelineJobsSectionProps {
  /** Restringe las listas y counts a un `plan.kind` server-side (FR MCP #1865).
   *  `"bug"` en Bugs, `"feature_request"` en FRs, `undefined` en Directivas. */
  planKindFilter?: PlanKind;
  /** Prefijo del `tableId` para localStorage — cada consumer separa sus prefs
   *  ("pipeline-jobs-bugs", "pipeline-jobs-frs", "pipeline-jobs-directives"). */
  tableIdPrefix: string;
  /** Sección para persistir el ViewMode (table|cards) en localStorage. Debe
   *  ser único por consumer. */
  viewModeSection: string;
  /** Jump-to-job por `plan_id`: cuando cambia a un id válido, escaneamos las
   *  3 stages buscando un job con ese `plan_id` y abrimos el modal al match.
   *  Preferimos la stage más avanzada (feature > design > triage) — ahí vive
   *  el gate humano vigente. */
  focusPlanId?: number | null;
  /** Contenido opcional a la derecha de los chips de bucket. Se usa hoy para
   *  meter una barra `PlansFilters compact` para el search por id (jump al
   *  job de un plan puntual). */
  filtersSlot?: ReactNode;
  variant?: PipelineDetailVariant;
  /** Sube al padre para abrir el modal del plan asociado (`PlansModal` con
   *  `view={kind:"detail", planId}`). Se apila encima del detail modal.
   *  El padre YA tiene una instancia de `PlansModal` para su tab Listado —
   *  esto la reusa. */
  onOpenPlan?: (planId: number) => void;
}

/** Sección "Pipeline embebida" — tabla/cards con modal de detalle. Reemplaza
 *  al `PipelineView` master-detail cuando el pipeline vive como tab dentro de
 *  Bugs/FRs/Directivas. Layout coherente con el resto de los paneles del panel:
 *
 *  - Primary tab bar de stages (Triage / Diseño / Feature).
 *  - JobFiltersBar (service_slug + status server-side).
 *  - Chips de bucket (filtro UX client-side) + view mode switch (table/cards).
 *  - Tabla o cards.
 *  - `PipelineJobDetailModal` para el detalle del job (row click).
 *  - `PipelineModal` para las acciones (approve / merge / requeue), apilado. */
export function PipelineJobsSection({
  planKindFilter, tableIdPrefix, viewModeSection,
  focusPlanId = null, filtersSlot, variant = "management",
  onOpenPlan,
}: PipelineJobsSectionProps) {
  const [sp, setSp] = useSearchParams();
  const qc = useQueryClient();

  const stage = useMemo(() => parseStage(sp.get("stage")), [sp]);
  const bucket = useMemo(() => parseBucket(sp.get("bucket")), [sp]);
  const serviceSlug = sp.get("job_service") ?? "";
  const status = sp.get("job_status") ?? "";
  const selectedJobId = useMemo(() => {
    const raw = sp.get("job");
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [sp]);
  const viewMode = useMemo(() => parseViewMode(sp.get("ui")), [sp]);

  // Seed inicial del ViewMode desde localStorage (mismo patrón que las páginas
  // de listado). Solo en mount y solo si la URL no trae `ui`.
  useEffect(() => {
    if (sp.has("ui")) return;
    const stored = readStoredViewMode(viewModeSection);
    if (stored && stored !== "table") {
      const params = new URLSearchParams(sp);
      params.set("ui", stored);
      setSp(params, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const patch = useCallback((patchObj: {
    stage?: PipelineStage;
    bucket?: JobBucket;
    serviceSlug?: string;
    status?: string;
    selectedJobId?: number | null;
  }) => {
    setSp((prev) => {
      const params = new URLSearchParams(prev);
      if ("stage" in patchObj && patchObj.stage !== undefined) {
        if (patchObj.stage === "triage") params.delete("stage");
        else params.set("stage", patchObj.stage);
      }
      if ("bucket" in patchObj && patchObj.bucket !== undefined) {
        if (patchObj.bucket === DEFAULT_BUCKET) params.delete("bucket");
        else params.set("bucket", patchObj.bucket);
      }
      if ("serviceSlug" in patchObj && patchObj.serviceSlug !== undefined) {
        if (patchObj.serviceSlug) params.set("job_service", patchObj.serviceSlug);
        else params.delete("job_service");
      }
      if ("status" in patchObj && patchObj.status !== undefined) {
        if (patchObj.status) params.set("job_status", patchObj.status);
        else params.delete("job_status");
      }
      if ("selectedJobId" in patchObj) {
        if (patchObj.selectedJobId == null) params.delete("job");
        else params.set("job", String(patchObj.selectedJobId));
      }
      return params;
    }, { replace: true });
  }, [setSp]);

  const handleSetViewMode = useCallback((next: ViewMode) => {
    writeStoredViewMode(viewModeSection, next);
    setSp((prev) => {
      const params = new URLSearchParams(prev);
      if (next === "table") params.delete("ui");
      else params.set("ui", next);
      return params;
    }, { replace: true });
  }, [setSp, viewModeSection]);

  const handleChangeStage = useCallback((next: PipelineStage) => {
    // Al cambiar de stage: reset de status (enum distinto por stage) y del
    // job seleccionado (era del stage anterior). service_slug se preserva.
    patch({ stage: next, status: "", selectedJobId: null });
  }, [patch]);

  const handleChangeBucket = useCallback((next: JobBucket) => {
    // El job seleccionado puede caer fuera del bucket nuevo — soltamos la
    // selección; el user re-elige.
    patch({ bucket: next, selectedJobId: null });
  }, [patch]);

  const handleReload = useCallback(() => {
    qc.invalidateQueries({ queryKey: [`usePipelineJobsList:${stage}`] });
    qc.invalidateQueries({ queryKey: ["usePipelineSummary"] });
  }, [qc, stage]);

  // Data del listado de la stage activa.
  const jobsList = usePipelineJobsList({
    stage, serviceSlug, status, planKindFilter, bucket,
  });

  // Counts para la primary tab bar (por stage) y los chips de bucket (por
  // stage activa). Un solo request server-side.
  const summary = usePipelineSummary(planKindFilter, serviceSlug || undefined);
  const stageCounts = useMemo(() => ({
    triage: summary.countsByStage.triage[bucket],
    design: summary.countsByStage.design[bucket],
    feature: summary.countsByStage.feature[bucket],
  }), [summary.countsByStage, bucket]);

  // Selección del modal (job detail). Se resuelve desde `selectedJobId` cruzando
  // contra la lista actual — cuando el user vuelve por deep-link o desde el
  // jump-to-plan, el `selectedJobId` viene primero y el snapshot llega después.
  const [selection, setSelection] = useState<PipelineJob | null>(null);
  useEffect(() => {
    if (selectedJobId == null) {
      setSelection(null);
      return;
    }
    if (selection && selection.job.id === selectedJobId) return;
    const found = jobsList.items.find((it) => it.job.id === selectedJobId);
    if (found) setSelection(found);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedJobId, jobsList.items]);

  const handleSelectJob = useCallback((entry: PipelineJob) => {
    setSelection(entry);
    patch({ selectedJobId: entry.job.id });
  }, [patch]);

  const handleCloseDetail = useCallback(() => {
    setSelection(null);
    patch({ selectedJobId: null });
  }, [patch]);

  // Modal de acciones (approve / merge / requeue). Se abre desde el detail
  // modal — HeroUI apila.
  const [actionView, setActionView] = useState<PipelineModalView>(null);

  // Jump-to-job por focusPlanId: escaneamos las 3 stages y saltamos al match
  // más avanzado (feature > design > triage). El fetch de las 3 lo hace el
  // padre vía useJobBucketCounts — acá no lo repetimos; en su lugar chequeamos
  // la lista activa primero, y si no está, hacemos un fetch on-demand.
  const [lastResolvedFocus, setLastResolvedFocus] = useState<number | null>(null);
  const [focusNotFound, setFocusNotFound] = useState<number | null>(null);

  // Estrategia simplificada: cuando entra un focusPlanId, buscamos primero en
  // la lista activa; si no está, forzamos un pasaje por feature → design →
  // triage cambiando de stage. Cada cambio dispara re-render y este efecto
  // vuelve a evaluar sobre la lista nueva. Corte del loop con `lastResolvedFocus`.
  useEffect(() => {
    if (focusPlanId == null) {
      setLastResolvedFocus(null);
      setFocusNotFound(null);
      return;
    }
    if (focusPlanId === lastResolvedFocus) return;
    if (jobsList.isLoading) return;

    const match = jobsList.items.find((it) => it.job.plan_id === focusPlanId);
    if (match) {
      patch({ selectedJobId: match.job.id });
      setSelection(match);
      setLastResolvedFocus(focusPlanId);
      setFocusNotFound(null);
      return;
    }
    // No estaba en la stage activa. Rotamos por prioridad. Si ya
    // rotamos por las 3 y no lo encontramos, marcamos not_found.
    const nextStage: PipelineStage | null =
      stage === "feature" ? "design" :
      stage === "design" ? "triage" :
      null;
    if (nextStage) {
      patch({ stage: nextStage, selectedJobId: null });
      return;
    }
    setFocusNotFound(focusPlanId);
    setLastResolvedFocus(focusPlanId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusPlanId, jobsList.isLoading, jobsList.items]);

  const hasServiceFilter = Boolean(serviceSlug);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      {focusNotFound != null && (
        <div
          role="status"
          className={
            "flex items-start gap-2 rounded-md px-3 py-2 text-xs "
            + "bg-warning-50 border border-warning-200 text-warning-700 flex-shrink-0"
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

      <div className="flex-shrink-0">
        <PipelineStageTabs
          value={stage}
          onChange={handleChangeStage}
          counts={stageCounts}
        />
      </div>

      <div className="flex-shrink-0">
        <JobFiltersBar
          serviceSlug={serviceSlug}
          status={status}
          statusOptions={STATUS_OPTIONS_BY_STAGE[stage]}
          onChangeService={(v) => patch({ serviceSlug: v, selectedJobId: null })}
          onChangeStatus={(v) => patch({ status: v, selectedJobId: null })}
          onReload={handleReload}
          isFetching={jobsList.isFetching}
          ariaPrefix="pipeline"
        />
      </div>

      <div className="flex-shrink-0">
        <PipelineJobsBucketFilter
          value={bucket}
          onChange={handleChangeBucket}
          counts={summary.countsByStage[stage]}
          rightSlot={
            <div className="flex items-center gap-3 flex-wrap">
              {filtersSlot}
              <ViewModeSwitch value={viewMode} onChange={handleSetViewMode} />
            </div>
          }
        />
      </div>

      <div className="flex-1 min-h-0">
        {viewMode === "table" ? (
          <PipelineJobsTable
            items={jobsList.items}
            stage={stage}
            bucket={bucket}
            totalUnfiltered={jobsList.totalUnfiltered}
            isLoading={jobsList.isLoading}
            error={jobsList.error}
            approx={jobsList.approx}
            tableIdPrefix={tableIdPrefix}
            hasServiceFilter={hasServiceFilter}
            onSelectJob={handleSelectJob}
          />
        ) : (
          <PipelineJobsCards
            items={jobsList.items}
            stage={stage}
            bucket={bucket}
            totalUnfiltered={jobsList.totalUnfiltered}
            isLoading={jobsList.isLoading}
            error={jobsList.error}
            approx={jobsList.approx}
            hasServiceFilter={hasServiceFilter}
            onSelectJob={handleSelectJob}
          />
        )}
      </div>

      <PipelineJobDetailModal
        selection={selection}
        onClose={handleCloseDetail}
        onOpenAction={(view) => setActionView(view)}
        onOpenPlan={onOpenPlan}
        variant={variant}
      />

      <PipelineModal
        view={actionView}
        onClose={() => setActionView(null)}
        onSetView={(next) => setActionView(next)}
      />
    </div>
  );
}
