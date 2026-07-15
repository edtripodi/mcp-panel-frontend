import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { mcp } from "../../../api/managementClient";
import type {
  DesignJob, DesignJobsListResponse,
  FeatureJob, FeatureJobsListResponse,
  PlanKind,
  TriageJob, TriageJobsListResponse,
} from "../../../api/types";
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
  /** Breakdown por etapa: `countsByStage.triage[bucket]` = cuántos jobs de
   *  triage caen en ese bucket. Sirve para pintar badges por sub-tab dentro
   *  de un mismo bucket (ej. "Esperando respuesta: 19" → 5 triage, 8 diseño,
   *  6 feature). */
  countsByStage: Record<PipelineStage, Record<JobBucket, number>>;
  /** Listas crudas por etapa (mismas 3 queries que alimentan los counts).
   *  Sirven para búsquedas client-side por `plan_id` (jump-to-job desde la
   *  barra de búsqueda) sin disparar queries duplicadas — el cache es
   *  compartido por queryKey. */
  jobsByStage: {
    triage: TriageJob[];
    design: DesignJob[];
    feature: FeatureJob[];
  };
  isLoading: boolean;
  /** Approximate: si al menos una de las 3 queries alcanzó el `LIMIT` cap,
   *  los counts pueden estar sub-contados. Se surface para poder mostrar
   *  chip "aprox" al lado si hiciera falta. */
  approx: boolean;
}

function emptyBucketRecord(): Record<JobBucket, number> {
  return Object.fromEntries(
    JOB_BUCKET_ORDER.map((b) => [b, 0]),
  ) as Record<JobBucket, number>;
}

/** Fetchea triage_jobs + design_jobs + feature_jobs (sin filtro de status ni
 *  service) y computa el count por `JobBucket` sumando las 3 etapas.
 *
 *  **Uso actual (post FR #1876)**: los counts para la bucket bar y los
 *  tabBadges viven en `usePipelineSummary` (endpoint agregado). Este hook
 *  queda como fuente de `jobsByStage` — necesario para el jump-to-job por
 *  `plan_id` del `PipelineView`. Pasar `enabled=false` cuando no se
 *  necesitan las listas (evita el fan-out).
 *
 *  `planKindFilter` (opcional, FR MCP #1865) restringe las 3 queries a un
 *  `plan.kind` server-side. */
export function useJobBucketCounts(
  planKindFilter?: PlanKind,
  { enabled = true }: { enabled?: boolean } = {},
): JobBucketCounts {
  const kindKey = planKindFilter ?? "any";
  const triage = useQuery({
    queryKey: ["useJobBucketCounts:triage", kindKey, LIMIT],
    queryFn: async () => {
      const params: Record<string, string | number> = { limit: LIMIT };
      if (planKindFilter) params.plan_kind = planKindFilter;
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
    queryKey: ["useJobBucketCounts:design", kindKey, LIMIT],
    queryFn: async () => {
      const params: Record<string, string | number> = { limit: LIMIT };
      if (planKindFilter) params.plan_kind = planKindFilter;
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
    queryKey: ["useJobBucketCounts:feature", kindKey, LIMIT],
    queryFn: async () => {
      const params: Record<string, string | number> = { limit: LIMIT };
      if (planKindFilter) params.plan_kind = planKindFilter;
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
 *  "Pipeline" a nivel página. Excluye `Todas` (que ES el total) y
 *  `Terminadas`. */
export function activePipelineCount(counts: Record<JobBucket, number>): number {
  return counts.in_progress + counts.awaiting_answers + counts.needs_human;
}
