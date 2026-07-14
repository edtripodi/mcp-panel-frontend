import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { mcp } from "../../../api/managementClient";
import type {
  PipelineStageSummary,
  PipelineSummaryResponse,
  PlanKind,
} from "../../../api/types";
import {
  JOB_BUCKET_ORDER, bucketForStatus, type JobBucket,
} from "../utils/jobBuckets";
import type { PipelineStage } from "./useJobBucketCounts";

const STALE_MS = 60_000;

/** Shape retornada por `usePipelineSummary`. Espejo del subset de counts
 *  de `JobBucketCounts` (sin `jobsByStage` — no hay lista, sólo counts).
 *  `approx` no existe: el server-side agrega con GROUP BY exacto. */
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
 *  `planKindFilter` (opcional, FR MCP #1865) restringe a un `plan.kind`
 *  server-side. `serviceSlug` restringe a un backend. */
export function usePipelineSummary(
  planKindFilter?: PlanKind,
  serviceSlug?: string,
): PipelineSummary {
  const kindKey = planKindFilter ?? "any";
  const serviceKey = serviceSlug ?? "any";

  const query = useQuery({
    queryKey: ["usePipelineSummary", kindKey, serviceKey],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (planKindFilter) params.plan_kind = planKindFilter;
      if (serviceSlug) params.service_slug = serviceSlug;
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
