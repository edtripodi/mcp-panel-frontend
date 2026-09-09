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
import {
  useJobBucketCounts,
  type PipelineStage, type PipelineStageOrAll,
} from "../hooks/useJobBucketCounts";
import { usePipelineJobsList } from "../hooks/usePipelineJobsList";
import { usePipelineSummary } from "../hooks/usePipelineSummary";
import {
  EMPTY_JOB_FILTERS, type PipelineJobFilters,
} from "../types/filters";
import type { PipelineModalView } from "../types/modalView";
import {
  JOB_BUCKET_ORDER, matchesBucket, type JobBucket,
} from "../utils/jobBuckets";
import {
  jobFiltersFromUrl, jobFiltersToUrl,
} from "../utils/serializePipelineFilters";
import { JobFiltersBar, type StatusOption } from "./JobFiltersBar";
import { PipelineJobDetailModal } from "./PipelineJobDetailModal";
import { PipelineJobsBucketFilter } from "./PipelineJobsBucketFilter";
import { PipelineJobsCards } from "./PipelineJobsCards";
import { PipelineJobsTable } from "./PipelineJobsTable";
import { PipelineModal } from "./PipelineModal";
import { PipelineStageTabs } from "./PipelineStageTabs";

const VALID_STAGES: readonly PipelineStageOrAll[] = [
  "all", "triage", "design", "feature",
];
const VALID_BUCKETS = new Set<JobBucket>(JOB_BUCKET_ORDER);

const STATUS_OPTIONS_BY_STAGE: Record<PipelineStage, StatusOption[]> = {
  triage: Object.entries(TRIAGE_JOB_STATUS_LABELS).map(([value, label]) => ({ value, label })),
  design: Object.entries(DESIGN_JOB_STATUS_LABELS).map(([value, label]) => ({ value, label })),
  feature: Object.entries(FEATURE_JOB_STATUS_LABELS).map(([value, label]) => ({ value, label })),
};

/** Default del stage tab: `"all"` combina las 3 etapas en una lista única. */
const DEFAULT_STAGE: PipelineStageOrAll = "all";

function parseStage(raw: string | null): PipelineStageOrAll {
  return VALID_STAGES.includes(raw as PipelineStageOrAll)
    ? (raw as PipelineStageOrAll)
    : DEFAULT_STAGE;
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
   *  Undefined = sin filtro (default de `/pipeline`). */
  planKindFilter?: PlanKind;
  /** Prefijo del `tableId` para localStorage — cada consumer separa sus prefs. */
  tableIdPrefix: string;
  /** Sección para persistir el ViewMode (table|cards) en localStorage. Debe
   *  ser único por consumer. */
  viewModeSection: string;
  /** Query param del ViewMode. Default `"ui"`, que es el que usan las páginas
   *  de listado.
   *
   *  Hay que overridearlo cuando el consumer convive en la MISMA página con
   *  otro `ViewModeSwitch` — desde que el pipeline es una tab de
   *  `/feature-requests`, la tab Listado también escribe `ui`, y compartir la
   *  clave acopla dos preferencias independientes: poner el listado en cards
   *  dejaba el pipeline en cards al cambiar de tab. No crashea (los dos
   *  aceptan el mismo enum), que es justamente por qué pasa desapercibido. */
  viewModeParam?: string;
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
 *  - Primary tab bar de stages (Todos / Triage / Diseño / Feature).
 *  - JobFiltersBar (service + status + popover Avanzado con la matriz completa
 *    del FR #1963 — rangos temporales, sprint, dev, team, scope, last_error,
 *    outcome/classification/awaiting_kind).
 *  - Chips de bucket (filtro UX client-side) + view mode switch (table/cards).
 *  - Tabla o cards.
 *  - `PipelineJobDetailModal` para el detalle del job (row click).
 *  - `PipelineModal` para las acciones (approve / merge / requeue), apilado. */
export function PipelineJobsSection({
  planKindFilter, tableIdPrefix, viewModeSection, viewModeParam = "ui",
  focusPlanId = null, filtersSlot, variant = "management",
  onOpenPlan,
}: PipelineJobsSectionProps) {
  const [sp, setSp] = useSearchParams();
  const qc = useQueryClient();

  const stage = useMemo(() => parseStage(sp.get("stage")), [sp]);
  const bucket = useMemo(() => parseBucket(sp.get("bucket")), [sp]);
  const selectedJobId = useMemo(() => {
    const raw = sp.get("job");
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [sp]);
  const viewMode = useMemo(
    () => parseViewMode(sp.get(viewModeParam)),
    [sp, viewModeParam],
  );

  // Filtros server-side (matriz completa del FR #1963). Se hidratan desde
  // los query params `job_*`. `plan_kind` viene por prop (no URL) — es la
  // decisión de la página, no del user.
  const filters = useMemo<PipelineJobFilters>(() => ({
    ...jobFiltersFromUrl(sp),
    plan_kind: planKindFilter,
  }), [sp, planKindFilter]);

  // Seed inicial del ViewMode desde localStorage (mismo patrón que las páginas
  // de listado). Solo en mount y solo si la URL no trae `ui`.
  useEffect(() => {
    if (sp.has(viewModeParam)) return;
    const stored = readStoredViewMode(viewModeSection);
    if (stored && stored !== "table") {
      const params = new URLSearchParams(sp);
      params.set(viewModeParam, stored);
      setSp(params, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const patchNav = useCallback((patchObj: {
    stage?: PipelineStageOrAll;
    bucket?: JobBucket;
    selectedJobId?: number | null;
  }) => {
    setSp((prev) => {
      const params = new URLSearchParams(prev);
      if ("stage" in patchObj && patchObj.stage !== undefined) {
        if (patchObj.stage === DEFAULT_STAGE) params.delete("stage");
        else params.set("stage", patchObj.stage);
      }
      if ("bucket" in patchObj && patchObj.bucket !== undefined) {
        if (patchObj.bucket === DEFAULT_BUCKET) params.delete("bucket");
        else params.set("bucket", patchObj.bucket);
      }
      if ("selectedJobId" in patchObj) {
        if (patchObj.selectedJobId == null) params.delete("job");
        else params.set("job", String(patchObj.selectedJobId));
      }
      return params;
    }, { replace: true });
  }, [setSp]);

  const patchFilters = useCallback((patch: Partial<PipelineJobFilters>) => {
    setSp((prev) => {
      const next: PipelineJobFilters = {
        ...jobFiltersFromUrl(prev),
        ...patch,
      };
      const params = new URLSearchParams(prev);
      jobFiltersToUrl(params, next);
      // Cambiar filtros invalida la selección del job actual (puede quedar
      // fuera del subset).
      params.delete("job");
      return params;
    }, { replace: true });
  }, [setSp]);

  const resetFilters = useCallback(() => {
    setSp((prev) => {
      const params = new URLSearchParams(prev);
      jobFiltersToUrl(params, EMPTY_JOB_FILTERS);
      params.delete("job");
      return params;
    }, { replace: true });
  }, [setSp]);

  const handleSetViewMode = useCallback((next: ViewMode) => {
    writeStoredViewMode(viewModeSection, next);
    setSp((prev) => {
      const params = new URLSearchParams(prev);
      if (next === "table") params.delete(viewModeParam);
      else params.set(viewModeParam, next);
      return params;
    }, { replace: true });
  }, [setSp, viewModeSection, viewModeParam]);

  const handleChangeStage = useCallback((next: PipelineStageOrAll) => {
    // Al cambiar de stage: reset de status (enum distinto por stage, y no
    // aplica en "all") y del job seleccionado. Otros filtros se preservan.
    patchFilters({ status: "" });
    patchNav({ stage: next, selectedJobId: null });
  }, [patchFilters, patchNav]);

  const handleChangeBucket = useCallback((next: JobBucket) => {
    patchNav({ bucket: next, selectedJobId: null });
  }, [patchNav]);

  const handleReload = useCallback(() => {
    qc.invalidateQueries({ queryKey: [`usePipelineJobsList:${stage}`] });
    qc.invalidateQueries({ queryKey: ["useJobBucketCounts:triage"] });
    qc.invalidateQueries({ queryKey: ["useJobBucketCounts:design"] });
    qc.invalidateQueries({ queryKey: ["useJobBucketCounts:feature"] });
    qc.invalidateQueries({ queryKey: ["usePipelineSummary"] });
  }, [qc, stage]);

  // Data del listado. Cuando `stage="all"`, no hay endpoint server-side
  // combinado; usamos `useJobBucketCounts` (fan-out de 3 requests cacheados)
  // y combinamos + filtramos client-side abajo. Cuando es una stage
  // específica, `usePipelineJobsList` filtra server-side.
  const isAllStage = stage === "all";
  const specificStage: PipelineStage = isAllStage ? "triage" : stage;
  const jobsList = usePipelineJobsList({
    stage: specificStage,
    filters,
    bucket,
  });

  // Counts para la primary tab bar (por stage) y los chips de bucket.
  const summary = usePipelineSummary(filters);
  const stageCounts = useMemo(() => ({
    all: summary.counts[bucket],
    triage: summary.countsByStage.triage[bucket],
    design: summary.countsByStage.design[bucket],
    feature: summary.countsByStage.feature[bucket],
  }), [summary.counts, summary.countsByStage, bucket]);

  // Scan cross-etapa. Usado por (a) jump-to-plan (`focusPlanId`) y (b) modo
  // "all" (fuente principal de items). En modo stage-específica con
  // focusPlanId=null, queda idle.
  const allStagesScan = useJobBucketCounts(
    filters,
    { enabled: isAllStage || focusPlanId != null },
  );

  // Items combinados para stage="all". Filtros client-side: service, bucket.
  // Sort por `requested_at` desc.
  const combinedAllItems = useMemo<PipelineJob[]>(() => {
    if (!isAllStage) return [];
    const wrap: PipelineJob[] = [
      ...allStagesScan.jobsByStage.triage.map(
        (job) => ({ kind: "triage" as const, job }),
      ),
      ...allStagesScan.jobsByStage.design.map(
        (job) => ({ kind: "design" as const, job }),
      ),
      ...allStagesScan.jobsByStage.feature.map(
        (job) => ({ kind: "feature" as const, job }),
      ),
    ];
    const filtered = wrap.filter((entry) => {
      if (filters.service_slug && entry.job.service_slug !== filters.service_slug) return false;
      if (!matchesBucket(entry.job, bucket)) return false;
      return true;
    });
    filtered.sort((a, b) => {
      const ta = a.job.requested_at ? Date.parse(a.job.requested_at) : 0;
      const tb = b.job.requested_at ? Date.parse(b.job.requested_at) : 0;
      return tb - ta;
    });
    return filtered;
  }, [isAllStage, allStagesScan.jobsByStage, filters.service_slug, bucket]);

  const totalUnfilteredAll = useMemo(() => {
    if (!isAllStage) return 0;
    return summary.totalByStage.triage
      + summary.totalByStage.design
      + summary.totalByStage.feature;
  }, [isAllStage, summary.totalByStage]);

  // Selección del modal (job detail).
  const [selection, setSelection] = useState<PipelineJob | null>(null);
  useEffect(() => {
    if (selectedJobId == null) {
      setSelection(null);
      return;
    }
    if (selection && selection.job.id === selectedJobId) return;
    const pool = isAllStage ? combinedAllItems : jobsList.items;
    const found = pool.find((it) => it.job.id === selectedJobId);
    if (found) setSelection(found);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedJobId, jobsList.items, combinedAllItems, isAllStage]);

  const handleSelectJob = useCallback((entry: PipelineJob) => {
    setSelection(entry);
    patchNav({ selectedJobId: entry.job.id });
  }, [patchNav]);

  const handleCloseDetail = useCallback(() => {
    setSelection(null);
    patchNav({ selectedJobId: null });
  }, [patchNav]);

  // Modal de acciones (approve / merge / requeue).
  const [actionView, setActionView] = useState<PipelineModalView>(null);

  // Jump-to-stage por focusPlanId.
  const [lastResolvedFocus, setLastResolvedFocus] = useState<number | null>(null);
  const [focusNotFound, setFocusNotFound] = useState<number | null>(null);

  useEffect(() => {
    if (focusPlanId == null) {
      setLastResolvedFocus(null);
      setFocusNotFound(null);
      return;
    }
    if (focusPlanId === lastResolvedFocus) return;
    if (allStagesScan.isLoading) return;

    const stagesWithMatch: PipelineStage[] = [];
    if (allStagesScan.jobsByStage.feature.some((j) => j.plan_id === focusPlanId)) {
      stagesWithMatch.push("feature");
    }
    if (allStagesScan.jobsByStage.design.some((j) => j.plan_id === focusPlanId)) {
      stagesWithMatch.push("design");
    }
    if (allStagesScan.jobsByStage.triage.some((j) => j.plan_id === focusPlanId)) {
      stagesWithMatch.push("triage");
    }
    if (stagesWithMatch.length === 0) {
      setFocusNotFound(focusPlanId);
      setLastResolvedFocus(focusPlanId);
      return;
    }
    if (!isAllStage && !stagesWithMatch.includes(stage)) {
      patchNav({ stage: stagesWithMatch[0], selectedJobId: null });
    }
    setLastResolvedFocus(focusPlanId);
    setFocusNotFound(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusPlanId, allStagesScan.isLoading, allStagesScan.jobsByStage, isAllStage]);

  // Filtro client-side por focusPlanId.
  const filteredItems = useMemo<PipelineJob[]>(() => {
    if (focusPlanId == null) {
      return isAllStage ? combinedAllItems : jobsList.items;
    }
    if (isAllStage) {
      return [
        ...allStagesScan.jobsByStage.triage
          .filter((j) => j.plan_id === focusPlanId)
          .map((job) => ({ kind: "triage" as const, job })),
        ...allStagesScan.jobsByStage.design
          .filter((j) => j.plan_id === focusPlanId)
          .map((job) => ({ kind: "design" as const, job })),
        ...allStagesScan.jobsByStage.feature
          .filter((j) => j.plan_id === focusPlanId)
          .map((job) => ({ kind: "feature" as const, job })),
      ];
    }
    if (stage === "triage") {
      return allStagesScan.jobsByStage.triage
        .filter((j) => j.plan_id === focusPlanId)
        .map((job) => ({ kind: "triage" as const, job }));
    }
    if (stage === "design") {
      return allStagesScan.jobsByStage.design
        .filter((j) => j.plan_id === focusPlanId)
        .map((job) => ({ kind: "design" as const, job }));
    }
    return allStagesScan.jobsByStage.feature
      .filter((j) => j.plan_id === focusPlanId)
      .map((job) => ({ kind: "feature" as const, job }));
  }, [
    jobsList.items, combinedAllItems, focusPlanId, stage, isAllStage,
    allStagesScan.jobsByStage,
  ]);

  const hasServiceFilter = Boolean(filters.service_slug);

  const listView = isAllStage
    ? {
        totalUnfiltered: totalUnfilteredAll,
        isLoading: allStagesScan.isLoading,
        isFetching: allStagesScan.isLoading,
        error: null as unknown,
        approx: allStagesScan.approx,
      }
    : {
        totalUnfiltered: jobsList.totalUnfiltered,
        isLoading: jobsList.isLoading,
        isFetching: jobsList.isFetching,
        error: jobsList.error,
        approx: jobsList.approx,
      };

  const bucketCounts = isAllStage
    ? summary.counts
    : summary.countsByStage[stage];

  const statusOptions = isAllStage ? [] : STATUS_OPTIONS_BY_STAGE[stage];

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
          filters={filters}
          statusOptions={statusOptions}
          onPatch={patchFilters}
          onReset={resetFilters}
          onReload={handleReload}
          isFetching={listView.isFetching}
          ariaPrefix="pipeline"
          showTriage={isAllStage || stage === "triage"}
          showFeature={isAllStage || stage === "feature"}
        />
      </div>

      <div className="flex-shrink-0">
        <PipelineJobsBucketFilter
          value={bucket}
          onChange={handleChangeBucket}
          counts={bucketCounts}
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
            items={filteredItems}
            stage={stage}
            bucket={bucket}
            totalUnfiltered={listView.totalUnfiltered}
            isLoading={listView.isLoading}
            error={listView.error}
            approx={listView.approx}
            tableIdPrefix={tableIdPrefix}
            hasServiceFilter={hasServiceFilter}
            focusPlanId={focusPlanId}
            onSelectJob={handleSelectJob}
          />
        ) : (
          <PipelineJobsCards
            items={filteredItems}
            stage={stage}
            bucket={bucket}
            totalUnfiltered={listView.totalUnfiltered}
            isLoading={listView.isLoading}
            error={listView.error}
            approx={listView.approx}
            hasServiceFilter={hasServiceFilter}
            focusPlanId={focusPlanId}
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
