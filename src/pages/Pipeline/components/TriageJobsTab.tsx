import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import { TRIAGE_JOB_STATUS_LABELS } from "../../../api/labels";
import type { TriageJob, TriageJobsListResponse } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { TriageJobCard } from "../../../components/TriageJobCard";
import { JobFiltersBar, type StatusOption } from "./JobFiltersBar";

const STATUS_OPTIONS: StatusOption[] = Object.entries(TRIAGE_JOB_STATUS_LABELS)
  .map(([value, label]) => ({ value, label }));

interface FiltrosState {
  serviceSlug: string;
  status: string;
}

export interface TriageJobsTabProps {
  onOpenDetail: (job: TriageJob) => void;
}

/** Bandeja del clasificador de intención (triage_jobs). Filtros server-side
 *  por service/status; refresco manual. */
export function TriageJobsTab({ onOpenDetail }: TriageJobsTabProps) {
  const [filtros, setFiltros] = useState<FiltrosState>({
    serviceSlug: "", status: "",
  });

  const { data, isLoading, error, isFetching, refetch } = useQuery({
    queryKey: [
      "getListarTriageJobs",
      filtros.serviceSlug || "any",
      filtros.status || "any",
    ],
    queryFn: async () => {
      const params: Record<string, string | number> = { limit: 50 };
      if (filtros.serviceSlug) params.service_slug = filtros.serviceSlug;
      if (filtros.status) params.status = filtros.status;
      return (
        await mcp.get<TriageJobsListResponse>(
          "/api/management/triage_jobs",
          { params },
        )
      ).data;
    },
  });

  const jobs: TriageJob[] = (data?.triage_jobs ?? []).filter(Boolean);
  const hasFilters = Boolean(filtros.serviceSlug || filtros.status);

  return (
    <div className="flex flex-col gap-4 h-full overflow-hidden">
      <JobFiltersBar
        serviceSlug={filtros.serviceSlug}
        status={filtros.status}
        statusOptions={STATUS_OPTIONS}
        onChangeService={(v) => setFiltros((p) => ({ ...p, serviceSlug: v }))}
        onChangeStatus={(v) => setFiltros((p) => ({ ...p, status: v }))}
        onReload={() => refetch()}
        isFetching={isFetching}
        ariaPrefix="triage_jobs"
      />

      <div className="flex-1 min-h-0 overflow-y-auto">
        {isLoading ? (
          <Spinner size="sm" label="Cargando corridas de triage…" />
        ) : error ? (
          <ApiErrorMessage error={error} />
        ) : jobs.length === 0 ? (
          <p className="text-default-500 mt-2">
            {hasFilters
              ? "No hay corridas de triage que matcheen estos filtros."
              : "No hay corridas de triage visibles para vos todavía."}
          </p>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-default-500">
              {jobs.length} corrida{jobs.length === 1 ? "" : "s"} — más reciente
              primero.
            </p>
            <ul className="space-y-3">
              {jobs.map((j) => (
                <TriageJobCard
                  key={j.id}
                  job={j}
                  showServiceSlug={!filtros.serviceSlug}
                  onOpenDetail={onOpenDetail}
                />
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
