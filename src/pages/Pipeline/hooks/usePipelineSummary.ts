import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { mcp } from "../../../api/managementClient";
import type {
  PipelineStageSummary,
  PipelineSummaryResponse,
} from "../../../api/types";
import {
  EMPTY_JOB_FILTERS, type PipelineJobFilters,
} from "../types/filters";
import {
  jobFiltersFingerprint,
  jobFiltersToServerParams,
} from "../utils/serializePipelineFilters";
import {
  JOB_BUCKET_ORDER, bucketForStatus, type JobBucket,
} from "../utils/jobBuckets";
import type { PipelineStage } from "./useJobBucketCounts";

const STALE_MS = 60_000;

/** Shape retornada por `usePipelineSummary`. `approx` no existe: el
 *  server-side agrega con GROUP BY exacto. */
export interface PipelineSummary {
  counts: Record<JobBucket, number>;
  countsByStage: Record<PipelineStage, Record<JobBucket, number>>;
  totalByStage: Record<PipelineStage, number>;
  isLoading: boolean;
}

function emptyBucketRecord(): Record<JobBucket, number> {
  return Object.fromEntries(
    JOB_BUCKET_ORDER.map((b) => [b, 0]),
  ) as Record<JobBucket, number>;
}

function fillBuckets(
  stageSummary: PipelineStageSummary | undefined,
): Record<JobBucket, number> {
  const r = emptyBucketRecord();
  if (!stageSummary) return r;
  r.all = stageSummary.total;
  for (const [status, count] of Object.entries(stageSummary.by_status)) {
    const b = bucketForStatus(status);
    r[b] += count;
  }
  return r;
}

/** Hook que consume `GET /api/management/pipeline/summary` (FR MCP #1876).
 *  Reemplaza el fan-out client-side de `useJobBucketCounts` para los counts
 *  del `PipelineView` — 3 queries paginadas con `limit=200` → 1 request
 *  agregado con GROUP BY server-side.
 *
 *  Recibe el mismo `PipelineJobFilters` que los otros hooks del pipeline
 *  (FR MCP #1963). El endpoint del summary NO acepta filtros específicos
 *  por stage (`outcome`, `classification`, `awaiting_kind`) — pasamos sólo
 *  el subset cross-endpoint. */
export function usePipelineSummary(
  filters: PipelineJobFilters = EMPTY_JOB_FILTERS,
): PipelineSummary {
  const filtersFp = jobFiltersFingerprint(filters);
  const svcKey = filters.service_slug || "any";
  const kindKey = filters.plan_kind ?? "any";

  const query = useQuery({
    queryKey: [
      "usePipelineSummary", svcKey, kindKey, filtersFp,
    ],
    queryFn: async () => {
      // El summary no discrimina endpoint — pasamos "triage" que ignora los
      // específicos por stage (`outcome`/`classification`/`awaiting_kind`) y
      // deja pasar los cross-endpoint. Los filtros específicos rompen el
      // agregado (no aplican a las 3 stages).
      const params = jobFiltersToServerParams(filters, "triage");
      // El summary tampoco acepta `status` (la agrupación ES por status),
      // así que lo sacamos si vino.
      delete params.status;
      return (
        await mcp.get<PipelineSummaryResponse>(
          "/api/management/pipeline/summary", { params },
        )
      ).data;
    },
    staleTime: STALE_MS,
  });

  return useMemo(() => {
    const triageBuckets = fillBuckets(query.data?.triage);
    const designBuckets = fillBuckets(query.data?.design);
    const featureBuckets = fillBuckets(query.data?.feature);

    const counts = emptyBucketRecord();
    for (const b of JOB_BUCKET_ORDER) {
      counts[b] = triageBuckets[b] + designBuckets[b] + featureBuckets[b];
    }

    return {
      counts,
      countsByStage: {
        triage: triageBuckets,
        design: designBuckets,
        feature: featureBuckets,
      },
      totalByStage: {
        triage: query.data?.triage.total ?? 0,
        design: query.data?.design.total ?? 0,
        feature: query.data?.feature.total ?? 0,
      },
      isLoading: query.isLoading,
    };
  }, [query.data, query.isLoading]);
}
