import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { mcp } from "../../../api/managementClient";
import type {
  DesignJob, DesignJobsListResponse,
  FeatureJob, FeatureJobsListResponse,
  TriageJob, TriageJobsListResponse,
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

const STALE_MS = 60_000;

/** Cap grande para tener counts razonablemente exactos. Si el volumen crece
 *  y estos endpoints devuelven >200 items, el count queda undercapped —
 *  FR #1876 pide un endpoint agregado que devuelva el breakdown sin fetch
 *  completo de la lista. */
const LIMIT = 200;

/** Etapa del pipeline. Usado como key de `countsByStage`. */
export type PipelineStage = "triage" | "design" | "feature";

/** Etapa como aparece en el tab bar del pipeline: las 3 etapas server-side
 *  + un pseudo-stage `"all"` que combina las 3 listas client-side. Es el
 *  selector que el user ve, distinto de `PipelineStage` (que sigue siendo el
 *  identificador server-side para elegir endpoint / clasificar un job). */
export type PipelineStageOrAll = "all" | PipelineStage;

/** Counts cross-etapa por bucket UX. Ver `jobBuckets.ts`. */
export interface JobBucketCounts {
  counts: Record<JobBucket, number>;
  /** Breakdown por etapa. */
  countsByStage: Record<PipelineStage, Record<JobBucket, number>>;
  /** Listas crudas por etapa. Sirven para búsquedas client-side por
   *  `plan_id` (jump-to-job desde la barra de búsqueda). */
  jobsByStage: {
    triage: TriageJob[];
    design: DesignJob[];
    feature: FeatureJob[];
  };
  isLoading: boolean;
  /** Approximate: si al menos una de las 3 queries alcanzó el `LIMIT`. */
  approx: boolean;
}

function emptyBucketRecord(): Record<JobBucket, number> {
  return Object.fromEntries(
    JOB_BUCKET_ORDER.map((b) => [b, 0]),
  ) as Record<JobBucket, number>;
}

/** Fetchea triage_jobs + design_jobs + feature_jobs con la matriz completa
 *  de filtros (FR MCP #1963) y computa el count por `JobBucket` sumando
 *  las 3 etapas.
 *
 *  **Uso actual (post FR #1876)**: los counts para la bucket bar y los
 *  tabBadges viven en `usePipelineSummary` (endpoint agregado). Este hook
 *  queda como fuente de `jobsByStage` — necesario para el jump-to-job por
 *  `plan_id`. Pasar `enabled=false` cuando no se necesitan las listas. */
export function useJobBucketCounts(
  filters: PipelineJobFilters = EMPTY_JOB_FILTERS,
  { enabled = true }: { enabled?: boolean } = {},
): JobBucketCounts {
  const filtersFp = jobFiltersFingerprint(filters);
  const svcKey = filters.service_slug || "any";
  const statusKey = filters.status || "any";
  const kindKey = filters.plan_kind ?? "any";

  const triage = useQuery({
    queryKey: [
      "useJobBucketCounts:triage",
      svcKey, statusKey, kindKey, LIMIT, filtersFp,
    ],
    queryFn: async () => {
      const params: Record<string, string | number | boolean> = {
        ...jobFiltersToServerParams(filters, "triage"),
        limit: LIMIT,
      };
      return (
        await mcp.get<TriageJobsListResponse>(
          "/api/management/triage_jobs", { params },
        )
      ).data;
    },
    staleTime: STALE_MS,
    enabled,
  });
  const design = useQuery({
    queryKey: [
      "useJobBucketCounts:design",
      svcKey, statusKey, kindKey, LIMIT, filtersFp,
    ],
    queryFn: async () => {
      const params: Record<string, string | number | boolean> = {
        ...jobFiltersToServerParams(filters, "design"),
        limit: LIMIT,
      };
      return (
        await mcp.get<DesignJobsListResponse>(
          "/api/management/design_jobs", { params },
        )
      ).data;
    },
    staleTime: STALE_MS,
    enabled,
  });
  const feature = useQuery({
    queryKey: [
      "useJobBucketCounts:feature",
      svcKey, statusKey, kindKey, LIMIT, filtersFp,
    ],
    queryFn: async () => {
      const params: Record<string, string | number | boolean> = {
        ...jobFiltersToServerParams(filters, "feature"),
        limit: LIMIT,
      };
      return (
        await mcp.get<FeatureJobsListResponse>(
          "/api/management/feature_jobs", { params },
        )
      ).data;
    },
    staleTime: STALE_MS,
    enabled,
  });

  return useMemo(() => {
    const counts = emptyBucketRecord();
    const countsByStage: Record<PipelineStage, Record<JobBucket, number>> = {
      triage: emptyBucketRecord(),
      design: emptyBucketRecord(),
      feature: emptyBucketRecord(),
    };

    const triageItems = triage.data?.triage_jobs ?? [];
    const designItems = design.data?.design_jobs ?? [];
    const featureItems = feature.data?.feature_jobs ?? [];

    for (const j of triageItems) {
      const b = bucketForStatus(j.status);
      counts.all++;
      counts[b]++;
      countsByStage.triage.all++;
      countsByStage.triage[b]++;
    }
    for (const j of designItems) {
      const b = bucketForStatus(j.status);
      counts.all++;
      counts[b]++;
      countsByStage.design.all++;
      countsByStage.design[b]++;
    }
    for (const j of featureItems) {
      const b = bucketForStatus(j.status);
      counts.all++;
      counts[b]++;
      countsByStage.feature.all++;
      countsByStage.feature[b]++;
    }

    const approx =
      triageItems.length >= LIMIT
      || designItems.length >= LIMIT
      || featureItems.length >= LIMIT;

    return {
      counts,
      countsByStage,
      jobsByStage: {
        triage: triageItems,
        design: designItems,
        feature: featureItems,
      },
      isLoading: triage.isLoading || design.isLoading || feature.isLoading,
      approx,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [triage.data, design.data, feature.data,
    triage.isLoading, design.isLoading, feature.isLoading]);
}

/** Suma los buckets "no terminales" — sirve para el badge de la tab
 *  "Pipeline" a nivel página. */
export function activePipelineCount(counts: Record<JobBucket, number>): number {
  return counts.in_progress + counts.awaiting_answers + counts.needs_human;
}
