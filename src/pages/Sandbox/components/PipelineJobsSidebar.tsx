import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { Activity, FileText, GitMerge, Shuffle } from "lucide-react";
import { useEffect, useMemo } from "react";
import { mcp } from "../../../api/managementClient";
import type {
  DesignJobsListResponse,
  FeatureJobsListResponse,
  PlanKind,
  TriageJobsListResponse,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import type { PipelineTab } from "../../Pipeline/components/PipelineTabsNav";
import {
  JOB_BUCKET_LABELS, matchesBucket, type JobBucket,
} from "../../Pipeline/utils/jobBuckets";
import type { PipelineStage } from "../../Pipeline/hooks/useJobBucketCounts";
import type { PipelineJob } from "./CompactJobCard";
import { CompactJobCard } from "./CompactJobCard";

const STALE_MS = 60_000;
const LIMIT = 50;

export interface PipelineJobsSidebarProps {
  tab: PipelineTab;
  onChangeTab: (next: PipelineTab) => void;
  serviceSlug: string;
  status: string;
  selectedJobId: number | null;
  onSelectJob: (job: PipelineJob) => void;
  /** Bucket UX activo. Se aplica client-side sobre `job.status` (el enum
   *  varía por etapa y no hay filtro multi-status server-side). `all` = sin
   *  filtro. Ver `jobBuckets.ts` para la clasificación. */
  bucket?: JobBucket;
  /** Cuando false, se oculta el sub-tab "Actividad". Default `true`.
   *  En sandbox la actividad cross-plan es útil; en las tabs "Pipeline" de
   *  Bugs/FRs no aporta (cada página ya tiene su feed de eventos). */
  showActivityTab?: boolean;
  /** Cantidad de jobs por sub-tab para el bucket activo. Se muestra como
   *  badge al lado del label. Se computa arriba con `useJobBucketCounts` y
   *  se pasa acá para reflejar el breakdown del bucket seleccionado (ej.
   *  "Esperando respuesta: 19" → 5 triage / 8 diseño / 6 feature). */
  tabBadges?: Record<PipelineStage, number>;
  /** Filtra las 3 listas server-side por `plan.kind` (FR MCP #1865). Se
   *  hardcodea en `/bugs > Pipeline` (`"bug"`) y `/feature-requests >
   *  Pipeline` (`"feature_request"`) para que las tabs dejen de mezclar
   *  kinds. Undefined = sin filtro (comportamiento de `/sandbox?view=pipeline`). */
  planKindFilter?: PlanKind;
  /** Cuando se provee, cada lista se filtra client-side a los jobs con ese
   *  `plan_id`. Usado por el jump-to-job de la barra de búsqueda de Planes
   *  para que el user vea sólo los jobs del plan buscado (en lugar de
   *  auto-abrir el modal — ver PipelineView). */
  focusPlanId?: number | null;
}

/** Sidebar de /sandbox?view=pipeline: sub-tabs (Triage/Diseño/Feature/
 *  Actividad) + lista compacta de jobs del tab activo. Cada tab dispara su
 *  propia query filtrada server-side por `service_slug` y `status`. La tab
 *  "Actividad" no lista jobs — el consumidor la usa como señal para
 *  renderizar el timeline full-width y ocultar la lista. */
export function PipelineJobsSidebar(
  {
    tab, onChangeTab, serviceSlug, status,
    selectedJobId, onSelectJob, bucket = "all",
    showActivityTab = true, tabBadges, planKindFilter,
    focusPlanId,
  }: PipelineJobsSidebarProps,
) {
  return (
    <div className="flex flex-col h-full min-h-0">
      <PipelineSubTabs
        value={tab}
        onChange={onChangeTab}
        showActivityTab={showActivityTab}
        badges={tabBadges}
      />

      <div className="flex-1 min-h-0 overflow-y-auto">
        {tab === "triage" && (
          <TriageList
            serviceSlug={serviceSlug}
            status={status}
            selectedJobId={selectedJobId}
            onSelectJob={onSelectJob}
            bucket={bucket}
            planKindFilter={planKindFilter}
            focusPlanId={focusPlanId}
          />
        )}
        {tab === "design" && (
          <DesignList
            serviceSlug={serviceSlug}
            status={status}
            selectedJobId={selectedJobId}
            onSelectJob={onSelectJob}
            bucket={bucket}
            planKindFilter={planKindFilter}
            focusPlanId={focusPlanId}
          />
        )}
        {tab === "feature" && (
          <FeatureList
            serviceSlug={serviceSlug}
            status={status}
            selectedJobId={selectedJobId}
            onSelectJob={onSelectJob}
            bucket={bucket}
            planKindFilter={planKindFilter}
            focusPlanId={focusPlanId}
          />
        )}
        {tab === "activity" && (
          <p className="text-xs text-default-500 p-3">
            La actividad se muestra a la derecha (timeline cross-plan).
          </p>
        )}
      </div>
    </div>
  );
}

interface SubTabsProps {
  value: PipelineTab;
  onChange: (next: PipelineTab) => void;
  showActivityTab: boolean;
  badges?: Record<PipelineStage, number>;
}

function PipelineSubTabs({ value, onChange, showActivityTab, badges }: SubTabsProps) {
  return (
    <nav
      role="tablist"
      aria-label="Etapa del pipeline"
      className="flex gap-0 border-b border-divider flex-shrink-0"
    >
      <SubTabBtn
        active={value === "triage"}
        onClick={() => onChange("triage")}
        icon={<Shuffle size={13} />}
        badge={badges?.triage}
      >
        Triage
      </SubTabBtn>
      <SubTabBtn
        active={value === "design"}
        onClick={() => onChange("design")}
        icon={<FileText size={13} />}
        badge={badges?.design}
      >
        Diseño
      </SubTabBtn>
      <SubTabBtn
        active={value === "feature"}
        onClick={() => onChange("feature")}
        icon={<GitMerge size={13} />}
        badge={badges?.feature}
      >
        Feature
      </SubTabBtn>
      {showActivityTab && (
        <SubTabBtn
          active={value === "activity"}
          onClick={() => onChange("activity")}
          icon={<Activity size={13} />}
        >
          Actividad
        </SubTabBtn>
      )}
    </nav>
  );
}

function SubTabBtn({
  active, onClick, icon, children, badge,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
  badge?: number;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={
        "flex-1 min-h-9 px-2 text-xs transition border-b-2 "
        + "inline-flex items-center justify-center gap-1 "
        + (active
          ? "border-primary text-primary font-medium"
          : "border-transparent text-default-500 hover:text-foreground")
      }
    >
      {icon}
      {children}
      {badge != null && badge > 0 && (
        <span
          className={
            "inline-flex items-center justify-center min-w-[1.25rem] h-4 "
            + "px-1 rounded-full text-[10px] font-semibold tabular-nums "
            + (active
              ? "bg-primary/15 text-primary"
              : "bg-default-100 text-default-600")
          }
          aria-label={`${badge} items`}
        >
          {badge}
        </span>
      )}
    </button>
  );
}

interface ListProps {
  serviceSlug: string;
  status: string;
  selectedJobId: number | null;
  onSelectJob: (job: PipelineJob) => void;
  bucket: JobBucket;
  planKindFilter?: PlanKind;
  focusPlanId?: number | null;
}

function emptyMessage(bucket: JobBucket, stage: "triage" | "design" | "feature"): string {
  if (bucket === "all") {
    return `Sin corridas de ${stage === "triage" ? "triage" : stage === "design" ? "diseño" : "feature"} con los filtros actuales.`;
  }
  return `Sin corridas de ${stage === "triage" ? "triage" : stage === "design" ? "diseño" : "feature"} en el bucket "${JOB_BUCKET_LABELS[bucket]}".`;
}

function TriageList({
  serviceSlug, status, selectedJobId, onSelectJob, bucket, planKindFilter,
  focusPlanId,
}: ListProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: [
      "getListarTriageJobs",
      serviceSlug || "any", status || "any", planKindFilter ?? "any", LIMIT,
    ],
    queryFn: async () => {
      const params: Record<string, string | number> = { limit: LIMIT };
      if (serviceSlug) params.service_slug = serviceSlug;
      if (status) params.status = status;
      if (planKindFilter) params.plan_kind = planKindFilter;
      return (
        await mcp.get<TriageJobsListResponse>(
          "/api/management/triage_jobs",
          { params },
        )
      ).data;
    },
    staleTime: STALE_MS,
  });

  const jobs = useMemo(
    () => {
      let arr = (data?.triage_jobs ?? []).filter(Boolean);
      // Filtro por ID exacto bypasea el bucket — consistente con `idLocked`
      // de PlansFilters. Si no hay id, aplicamos el bucket normal.
      if (focusPlanId != null) return arr.filter((j) => j.plan_id === focusPlanId);
      return arr.filter((j) => matchesBucket(j, bucket));
    },
    [data, bucket, focusPlanId],
  );

  // Auto-select del primer job cuando no hay selectedJobId, o cuando el
  // selectedJobId no está en la lista actual (deep-link inválido o cambio
  // de filtro que sacó el actual).
  useEffect(() => {
    if (jobs.length === 0) return;
    const currentIsVisible = selectedJobId != null
      && jobs.some((j) => j.id === selectedJobId);
    if (currentIsVisible) return;
    if (selectedJobId != null) return; // deep-link inválido: no lo sobreescribimos
    onSelectJob({ kind: "triage", job: jobs[0] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobs, selectedJobId]);

  if (isLoading) return <Spinner size="sm" />;
  if (error) return <ApiErrorMessage error={error} />;
  if (jobs.length === 0) {
    return (
      <p className="text-xs text-default-500 p-3">
        {emptyMessage(bucket, "triage")}
      </p>
    );
  }

  return (
    <ul
      role="listbox"
      aria-label="Corridas de triage"
      className="flex flex-col divide-y divide-divider"
    >
      {jobs.map((job) => (
        <li key={job.id}>
          <CompactJobCard
            entry={{ kind: "triage", job }}
            isSelected={selectedJobId === job.id}
            showServiceSlug={!serviceSlug}
            onClick={() => onSelectJob({ kind: "triage", job })}
          />
        </li>
      ))}
    </ul>
  );
}

function DesignList({
  serviceSlug, status, selectedJobId, onSelectJob, bucket, planKindFilter,
  focusPlanId,
}: ListProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: [
      "getListarDesignJobs",
      serviceSlug || "any", status || "any", planKindFilter ?? "any", LIMIT,
    ],
    queryFn: async () => {
      const params: Record<string, string | number> = { limit: LIMIT };
      if (serviceSlug) params.service_slug = serviceSlug;
      if (status) params.status = status;
      if (planKindFilter) params.plan_kind = planKindFilter;
      return (
        await mcp.get<DesignJobsListResponse>(
          "/api/management/design_jobs",
          { params },
        )
      ).data;
    },
    staleTime: STALE_MS,
  });

  const jobs = useMemo(
    () => {
      let arr = (data?.design_jobs ?? []).filter(Boolean);
      if (focusPlanId != null) return arr.filter((j) => j.plan_id === focusPlanId);
      return arr.filter((j) => matchesBucket(j, bucket));
    },
    [data, bucket, focusPlanId],
  );

  useEffect(() => {
    if (jobs.length === 0) return;
    if (selectedJobId != null && jobs.some((j) => j.id === selectedJobId)) return;
    if (selectedJobId != null) return;
    onSelectJob({ kind: "design", job: jobs[0] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobs, selectedJobId]);

  if (isLoading) return <Spinner size="sm" />;
  if (error) return <ApiErrorMessage error={error} />;
  if (jobs.length === 0) {
    return (
      <p className="text-xs text-default-500 p-3">
        {emptyMessage(bucket, "design")}
      </p>
    );
  }

  return (
    <ul
      role="listbox"
      aria-label="Corridas de diseño"
      className="flex flex-col divide-y divide-divider"
    >
      {jobs.map((job) => (
        <li key={job.id}>
          <CompactJobCard
            entry={{ kind: "design", job }}
            isSelected={selectedJobId === job.id}
            showServiceSlug={!serviceSlug}
            onClick={() => onSelectJob({ kind: "design", job })}
          />
        </li>
      ))}
    </ul>
  );
}

function FeatureList({
  serviceSlug, status, selectedJobId, onSelectJob, bucket, planKindFilter,
  focusPlanId,
}: ListProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: [
      "getListarFeatureJobs",
      serviceSlug || "any", status || "any", planKindFilter ?? "any", LIMIT,
    ],
    queryFn: async () => {
      const params: Record<string, string | number> = { limit: LIMIT };
      if (serviceSlug) params.service_slug = serviceSlug;
      if (status) params.status = status;
      if (planKindFilter) params.plan_kind = planKindFilter;
      return (
        await mcp.get<FeatureJobsListResponse>(
          "/api/management/feature_jobs",
          { params },
        )
      ).data;
    },
    staleTime: STALE_MS,
  });

  const jobs = useMemo(
    () => {
      let arr = (data?.feature_jobs ?? []).filter(Boolean);
      if (focusPlanId != null) return arr.filter((j) => j.plan_id === focusPlanId);
      return arr.filter((j) => matchesBucket(j, bucket));
    },
    [data, bucket, focusPlanId],
  );

  useEffect(() => {
    if (jobs.length === 0) return;
    if (selectedJobId != null && jobs.some((j) => j.id === selectedJobId)) return;
    if (selectedJobId != null) return;
    onSelectJob({ kind: "feature", job: jobs[0] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobs, selectedJobId]);

  if (isLoading) return <Spinner size="sm" />;
  if (error) return <ApiErrorMessage error={error} />;
  if (jobs.length === 0) {
    return (
      <p className="text-xs text-default-500 p-3">
        {emptyMessage(bucket, "feature")}
      </p>
    );
  }

  return (
    <ul
      role="listbox"
      aria-label="Corridas de feature"
      className="flex flex-col divide-y divide-divider"
    >
      {jobs.map((job) => (
        <li key={job.id}>
          <CompactJobCard
            entry={{ kind: "feature", job }}
            isSelected={selectedJobId === job.id}
            showServiceSlug={!serviceSlug}
            onClick={() => onSelectJob({ kind: "feature", job })}
          />
        </li>
      ))}
    </ul>
  );
}
