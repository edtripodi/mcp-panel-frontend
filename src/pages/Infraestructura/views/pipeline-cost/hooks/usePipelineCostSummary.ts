import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { mcp } from "../../../../../api/managementClient";
import type {
  PipelineCostBucket,
  PipelineCostSummaryResponse,
} from "../../../../../api/types";
import type { PipelineRunFilters } from "../types/pipelineCostFilters";
import type { PipelineCostSummaryModel } from "../types/pipelineRunModel";
import {
  pipelineRunFiltersFingerprint,
  pipelineRunFiltersToServerParams,
} from "../utils/serializePipelineRunFilters";
import { buildPipelineCostSummaryModel } from "./buildPipelineCostSummaryModel";

const STALE_MS = 30_000;
/** El espacio de query keys es combinatorio (filtros × bucket): sin acotar el
 *  gc, el cache crece sin techo con cada combinación que el user prueba. */
const GC_MS = 2 * 60_000;

export interface PipelineCostSummaryResult {
  model: PipelineCostSummaryModel | null;
  isLoading: boolean;
  isFetching: boolean;
  error: unknown;
}

/** Query del dashboard de costos (`GET /pipeline/runs/summary`).
 *
 *  `mcp.get` inline, sin wrapper en `managementClient.ts`: el endpoint tiene un
 *  solo consumidor. El precedente del repo (`usePlansList`, `usePipelineSummary`)
 *  reserva los wrappers para lo que consumen 2+ vistas.
 *
 *  **Sin polling, a propósito.** Es una agregación sobre un rango temporal, no
 *  un "¿esta corrida sigue viva?" — eso lo cubren la tabla (8s) y el detalle
 *  (4s). Refrescar la factura entera cada pocos segundos sería caro y no
 *  respondería ninguna pregunta que el user se esté haciendo.
 *
 *  El prefijo de la query key es propio y **no se comparte** con el de la
 *  lista: si las dos colgaran de una key genérica, un `invalidateQueries` de
 *  una tiraría el cache de la otra. */
export function usePipelineCostSummary(
  filters: PipelineRunFilters,
  bucket: PipelineCostBucket,
): PipelineCostSummaryResult {
  const fingerprint = useMemo(
    () => pipelineRunFiltersFingerprint(filters),
    [filters],
  );

  const query = useQuery({
    queryKey: ["getPipelineCostSummary", fingerprint, bucket] as const,
    queryFn: async () => {
      const params = pipelineRunFiltersToServerParams(filters, "summary", {
        bucket,
      });
      const res = await mcp.get<PipelineCostSummaryResponse>(
        "/api/management/pipeline/runs/summary",
        { params },
      );
      return res.data;
    },
    staleTime: STALE_MS,
    gcTime: GC_MS,
  });

  const model = useMemo(
    () => (query.data ? buildPipelineCostSummaryModel(query.data) : null),
    [query.data],
  );

  return {
    model,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error,
  };
}
