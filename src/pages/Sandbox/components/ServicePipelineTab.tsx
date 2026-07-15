import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { mcp } from "../../../api/managementClient";
import {
  designJobStatusColor, designJobStatusLabel,
  featureJobStatusColor, featureJobStatusLabel,
  triageClassificationColor, triageClassificationLabel,
  triageJobStatusLabel,
} from "../../../api/labels";
import type {
  DesignJob, DesignJobsListResponse,
  FeatureJob, FeatureJobsListResponse,
  TriageJob, TriageJobsListResponse,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";

const PIPELINE_TAB_STALE_MS = 60 * 1000;
const LIMIT_PER_SECTION = 10;

export interface ServicePipelineTabProps {
  serviceSlug: string;
  /** Se dispara cuando el usuario clickea "Ver en Pipeline". El caller
   *  típicamente cierra el drawer y navega a `/pipeline`. */
  onNavigateToPipeline?: () => void;
}

/** Tab del drawer que lista los jobs del pipeline auto-fixer sobre este
 *  service: triage / design / feature. Fetchea las 3 bandejas en paralelo
 *  filtradas server-side por `service_slug`. Cada card compacta linkea "Ver
 *  en Pipeline" que cierra el drawer y navega a `/pipeline?stage=<kind>` +
 *  filtra el service en la bandeja destino. */
export function ServicePipelineTab(
  { serviceSlug, onNavigateToPipeline }: ServicePipelineTabProps,
) {
  const navigate = useNavigate();

  const triageQuery = useQuery({
    queryKey: ["getListarTriageJobs", "svc", serviceSlug, LIMIT_PER_SECTION],
    queryFn: async () => (
      await mcp.get<TriageJobsListResponse>(
        "/api/management/triage_jobs",
        { params: { service_slug: serviceSlug, limit: LIMIT_PER_SECTION } },
      )
    ).data,
    staleTime: PIPELINE_TAB_STALE_MS,
  });

  const designQuery = useQuery({
    queryKey: ["getListarDesignJobs", "svc", serviceSlug, LIMIT_PER_SECTION],
    queryFn: async () => (
      await mcp.get<DesignJobsListResponse>(
        "/api/management/design_jobs",
        { params: { service_slug: serviceSlug, limit: LIMIT_PER_SECTION } },
      )
    ).data,
    staleTime: PIPELINE_TAB_STALE_MS,
  });

  const featureQuery = useQuery({
    queryKey: ["getListarFeatureJobs", "svc", serviceSlug, LIMIT_PER_SECTION],
    queryFn: async () => (
      await mcp.get<FeatureJobsListResponse>(
        "/api/management/feature_jobs",
        { params: { service_slug: serviceSlug, limit: LIMIT_PER_SECTION } },
      )
    ).data,
    staleTime: PIPELINE_TAB_STALE_MS,
  });

  const goToPipeline = (stage: "triage" | "design" | "feature") => {
    onNavigateToPipeline?.();
    const params = new URLSearchParams();
    if (stage !== "triage") params.set("stage", stage);
    params.set("job_service", serviceSlug);
    navigate(`/pipeline?${params.toString()}`);
  };

  return (
    <div className="flex flex-col gap-5">
      <PipelineSection
        title="Triage"
        totalLabel="corridas de triage"
        query={triageQuery}
        emptyText="Sin corridas de triage para este service."
        onOpenAll={() => goToPipeline("triage")}
      >
        {(triageQuery.data?.triage_jobs ?? []).filter(Boolean).map((job) => (
          <TriageRow key={job.id} job={job} />
        ))}
      </PipelineSection>

      <PipelineSection
        title="Diseño"
        totalLabel="corridas de diseño"
        query={designQuery}
        emptyText="Sin corridas de diseño para este service."
        onOpenAll={() => goToPipeline("design")}
      >
        {(designQuery.data?.design_jobs ?? []).filter(Boolean).map((job) => (
          <DesignRow key={job.id} job={job} />
        ))}
      </PipelineSection>

      <PipelineSection
        title="Feature"
        totalLabel="corridas de feature"
        query={featureQuery}
        emptyText="Sin corridas de feature para este service."
        onOpenAll={() => goToPipeline("feature")}
      >
        {(featureQuery.data?.feature_jobs ?? []).filter(Boolean).map((job) => (
          <FeatureRow key={job.id} job={job} />
        ))}
      </PipelineSection>
    </div>
  );
}

interface PipelineSectionProps {
  title: string;
  totalLabel: string;
  query: {
    isLoading: boolean;
    error: unknown;
    data?: { count?: number } | undefined;
  };
  emptyText: string;
  onOpenAll: () => void;
  children: React.ReactNode;
}

function PipelineSection(
  { title, totalLabel, query, emptyText, onOpenAll, children }: PipelineSectionProps,
) {
  // Los hijos vienen como fragmentos ya filtrados. Contamos con la propia
  // longitud del array de children mapeado para el empty state.
  const isEmpty = Array.isArray(children)
    ? (children as React.ReactNode[]).length === 0
    : !children;
  return (
    <section className="flex flex-col gap-2">
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          {query.data?.count != null && (
            <span className="text-xs text-default-500">
              ({query.data.count} {totalLabel})
            </span>
          )}
        </div>
        <Button size="sm" variant="light" onPress={onOpenAll}>
          Ver en Pipeline
        </Button>
      </header>
      {query.isLoading ? (
        <Spinner size="sm" />
      ) : query.error ? (
        <ApiErrorMessage error={query.error} />
      ) : isEmpty ? (
        <p className="text-xs text-default-500">{emptyText}</p>
      ) : (
        <ul className="flex flex-col gap-1.5">{children}</ul>
      )}
    </section>
  );
}

function TriageRow({ job }: { job: TriageJob }) {
  return (
    <li className="border border-default-200 rounded-md p-2 flex flex-wrap items-center gap-2">
      <code className="text-xs text-default-500">Triage #{job.id}</code>
      <Chip size="sm" variant="flat" color="default">
        {triageJobStatusLabel(job.status)}
      </Chip>
      {job.classification && (
        <Chip
          size="sm"
          variant="flat"
          color={triageClassificationColor(job.classification)}
        >
          {triageClassificationLabel(job.classification)}
        </Chip>
      )}
      {job.plan_title && (
        <span className="text-xs text-foreground truncate">
          {job.plan_title}
        </span>
      )}
    </li>
  );
}

function DesignRow({ job }: { job: DesignJob }) {
  return (
    <li className="border border-default-200 rounded-md p-2 flex flex-wrap items-center gap-2">
      <code className="text-xs text-default-500">Diseño #{job.id}</code>
      <Chip size="sm" variant="flat" color={designJobStatusColor(job.status)}>
        {designJobStatusLabel(job.status)}
      </Chip>
      {job.rounds > 0 && (
        <span className="text-xs text-default-500">
          {job.rounds} ronda{job.rounds === 1 ? "" : "s"}
        </span>
      )}
      {job.plan_title && (
        <span className="text-xs text-foreground truncate">
          {job.plan_title}
        </span>
      )}
    </li>
  );
}

function FeatureRow({ job }: { job: FeatureJob }) {
  return (
    <li className="border border-default-200 rounded-md p-2 flex flex-wrap items-center gap-2">
      <code className="text-xs text-default-500">Feature #{job.id}</code>
      <Chip size="sm" variant="flat" color={featureJobStatusColor(job.status)}>
        {featureJobStatusLabel(job.status)}
      </Chip>
      {job.branch && (
        <code className="text-xs text-default-500">{job.branch}</code>
      )}
      {job.plan_title && (
        <span className="text-xs text-foreground truncate">
          {job.plan_title}
        </span>
      )}
    </li>
  );
}
