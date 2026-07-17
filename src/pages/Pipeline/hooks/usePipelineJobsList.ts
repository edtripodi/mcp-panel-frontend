import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { mcp } from "../../../api/managementClient";
import type {
  DesignJobsListResponse,
  FeatureJobsListResponse,
  TriageJobsListResponse,
} from "../../../api/types";
import type { PipelineJob } from "../../Sandbox/components/CompactJobCard";
import {
  EMPTY_JOB_FILTERS, type PipelineJobFilters,
} from "../types/filters";
import {
  jobFiltersFingerprint,
  jobFiltersToServerParams,
} from "../utils/serializePipelineFilters";
import { matchesBucket, type JobBucket } from "../utils/jobBuckets";
import type { PipelineStage } from "./useJobBucketCounts";

const STALE_MS = 60_000;

/** Cap alineado con `useJobBucketCounts` para que la tabla y los counts del
 *  summary siempre coincidan (si el total server-side supera 200, ambos
 *  subcuentan por igual). */
const DEFAULT_LIMIT = 200;

export interface UsePipelineJobsListParams {
  stage: PipelineStage;
  /** Set completo de filtros server-side (FR MCP #1963). */
  filters?: PipelineJobFilters;
  /** Filtro UX client-side por bucket. */
  bucket?: JobBucket;
  limit?: number;
}

export interface UsePipelineJobsListResult {
  items: PipelineJob[];
  /** Total tal como vino del server (pre bucket-filter client-side). */
  totalUnfiltered: number;
  isLoading: boolean;
  isFetching: boolean;
  error: unknown;
  /** True si la respuesta pegó al `limit` — los counts pueden estar subcapped. */
  approx: boolean;
}

/** Lista jobs de UNA stage con filtros server-side (`PipelineJobFilters`
 *  completo del FR #1963) + filtro `bucket` client-side. Wrapea cada job
 *  crudo en el discriminated union `PipelineJob` para que la tabla/cards
 *  no tengan que saber de qué stage viene el item. */
export function usePipelineJobsList({
  stage,
  filters = EMPTY_JOB_FILTERS,
  bucket = "all",
  limit = DEFAULT_LIMIT,
}: UsePipelineJobsListParams): UsePipelineJobsListResult {
  const endpoint =
    stage === "triage" ? "/api/management/triage_jobs" :
    stage === "design" ? "/api/management/design_jobs" :
    "/api/management/feature_jobs";

  const filtersFp = jobFiltersFingerprint(filters);
  const svcKey = filters.service_slug || "any";
  const statusKey = filters.status || "any";
  const kindKey = filters.plan_kind ?? "any";

  const query = useQuery({
    queryKey: [
      `usePipelineJobsList:${stage}`,
      svcKey, statusKey, kindKey, limit, filtersFp,
    ],
    queryFn: async () => {
      const params: Record<string, string | number | boolean> = {
        ...jobFiltersToServerParams(filters, stage),
        limit,
      };
      if (stage === "triage") {
        return (await mcp.get<TriageJobsListResponse>(endpoint, { params })).data;
      }
      if (stage === "design") {
        return (await mcp.get<DesignJobsListResponse>(endpoint, { params })).data;
      }
      return (await mcp.get<FeatureJobsListResponse>(endpoint, { params })).data;
    },
    staleTime: STALE_MS,
  });

  const wrapped = useMemo<PipelineJob[]>(() => {
    if (!query.data) return [];
    if (stage === "triage") {
      const raw = (query.data as TriageJobsListResponse).triage_jobs ?? [];
      return raw
        .filter(Boolean)
        .filter((j) => matchesBucket(j, bucket))
        .map((job) => ({ kind: "triage" as const, job }));
    }
    if (stage === "design") {
      const raw = (query.data as DesignJobsListResponse).design_jobs ?? [];
      return raw
        .filter(Boolean)
        .filter((j) => matchesBucket(j, bucket))
        .map((job) => ({ kind: "design" as const, job }));
    }
    const raw = (query.data as FeatureJobsListResponse).feature_jobs ?? [];
    return raw
      .filter(Boolean)
      .filter((j) => matchesBucket(j, bucket))
      .map((job) => ({ kind: "feature" as const, job }));
  }, [query.data, stage, bucket]);

  const totalUnfiltered = useMemo(() => {
    if (!query.data) return 0;
    if (stage === "triage") {
      const d = query.data as TriageJobsListResponse;
      return d.total ?? d.count ?? (d.triage_jobs?.length ?? 0);
    }
    if (stage === "design") {
      const d = query.data as DesignJobsListResponse;
      return d.total ?? d.count ?? (d.design_jobs?.length ?? 0);
    }
    const d = query.data as FeatureJobsListResponse;
    return d.total ?? d.count ?? (d.feature_jobs?.length ?? 0);
  }, [query.data, stage]);

  const approx = useMemo(() => {
    if (!query.data) return false;
    const rawLen =
      stage === "triage"
        ? ((query.data as TriageJobsListResponse).triage_jobs ?? []).length :
      stage === "design"
        ? ((query.data as DesignJobsListResponse).design_jobs ?? []).length :
      ((query.data as FeatureJobsListResponse).feature_jobs ?? []).length;
    return rawLen >= limit;
  }, [query.data, stage, limit]);

  return {
    items: wrapped,
    totalUnfiltered,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error,
    approx,
  };
}
