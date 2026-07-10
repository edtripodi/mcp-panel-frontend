import { Spinner } from "@heroui/spinner";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { mcp } from "../../../api/managementClient";
import { TRIAGE_JOB_STATUS_LABELS } from "../../../api/labels";
import type { TriageJob } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { Pagination } from "../../../components/Pagination";
import { TriageJobCard } from "../../../components/TriageJobCard";
import { normalizePaged } from "../../../lib/pagination";
import { JobFiltersBar, type StatusOption } from "./JobFiltersBar";

const STATUS_OPTIONS: StatusOption[] = Object.entries(TRIAGE_JOB_STATUS_LABELS)
  .map(([value, label]) => ({ value, label }));

const PAGE_SIZE = 50;

interface FiltrosState {
  serviceSlug: string;
  status: string;
}

export interface TriageJobsTabProps {
  onOpenDetail: (job: TriageJob) => void;
}

/** Bandeja del clasificador de intención (triage_jobs). Filtros server-side
 *  por service/status + paginación numerada offset (directiva #1835). */
export function TriageJobsTab({ onOpenDetail }: TriageJobsTabProps) {
  const [filtros, setFiltros] = useState<FiltrosState>({
    serviceSlug: "", status: "",
  });

  const filterKey = useMemo(
    () => JSON.stringify(filtros),
    [filtros],
  );

  const [page, setPage] = useState<number>(1);
  useEffect(() => {
    setPage(1);
  }, [filterKey]);

  const { data, isLoading, error, isFetching, refetch } = useQuery({
    queryKey: ["getListarTriageJobs", filterKey, page],
    queryFn: async () => {
      const params: Record<string, string | number> = {
        page, page_size: PAGE_SIZE,
      };
      if (filtros.serviceSlug) params.service_slug = filtros.serviceSlug;
      if (filtros.status) params.status = filtros.status;
      const raw = (
        await mcp.get("/api/management/triage_jobs", { params })
      ).data;
      return normalizePaged<TriageJob>(raw);
    },
    placeholderData: keepPreviousData,
  });

  const jobs = useMemo(
    () => (data?.items ?? []).filter(Boolean),
    [data],
  );
  const total = data?.total ?? jobs.length;
  const totalPages = data?.total_pages ?? 1;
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
              {total} corrida{total === 1 ? "" : "s"} — más reciente primero
              {totalPages > 1 && <> · pág. {page} de {totalPages}</>}.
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

      <Pagination
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
        isFetching={isFetching}
      />
    </div>
  );
}
