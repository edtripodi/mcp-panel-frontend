import { useQuery } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { useMemo } from "react";
import { mcp } from "../../../../../api/managementClient";
import type { PipelineRunDetailResponse } from "../../../../../api/types";
import type { PipelineRunDetailModel } from "../types/pipelineRunModel";
import { buildPipelineRunDetailModel } from "./buildPipelineRunDetailModel";

const STALE_MS = 5_000;
/** Es donde el user está mirando activamente, así que va más tenso que la
 *  tabla (8s). Sigue siendo un solo ticket: el costo del request es chico. */
const IN_FLIGHT_POLL_MS = 4_000;

export interface PipelineRunDetailResult {
  model: PipelineRunDetailModel | null;
  isLoading: boolean;
  error: unknown;
  /** `404 run_not_found` **no es un error**: el ticket existe pero nunca pasó
   *  por el pipeline. Se separa para que la UI muestre un empty-state neutro
   *  en vez de un bloque rojo. */
  isNotFound: boolean;
  /** `503 pipeline_runs_unavailable`: las tablas PG-only no están en este
   *  entorno. Mensaje bloqueante distinto de un error de datos. */
  isUnavailable: boolean;
}

function statusOf(err: unknown): number {
  return err instanceof AxiosError ? (err.response?.status ?? 0) : 0;
}

/** Detalle de UN ticket (`GET /pipeline/runs/{plan_id}`).
 *
 *  **`retry` con guard explícito de 4xx.** 400/403/404 son respuestas
 *  legítimas del contrato, no fallos transitorios: reintentarlas gasta
 *  requests, retrasa el mensaje real y —en el caso del 403— insiste contra una
 *  ACL que no va a cambiar. Sólo se reintenta 5xx, una vez. */
export function usePipelineRunDetail(
  planId: number | null,
): PipelineRunDetailResult {
  const query = useQuery({
    queryKey: ["getPipelineRunDetail", planId] as const,
    queryFn: async () => {
      const res = await mcp.get<PipelineRunDetailResponse>(
        `/api/management/pipeline/runs/${planId}`,
      );
      return res.data;
    },
    enabled: planId != null,
    staleTime: STALE_MS,
    retry: (failureCount, err) => {
      if (failureCount >= 1) return false;
      return statusOf(err) >= 500;
    },
    refetchInterval: (q) =>
      q.state.data?.run?.finished_at == null && q.state.data != null
        ? IN_FLIGHT_POLL_MS
        : false,
  });

  const model = useMemo(
    () => (query.data ? buildPipelineRunDetailModel(query.data) : null),
    [query.data],
  );

  const status = statusOf(query.error);

  return {
    model,
    isLoading: query.isLoading,
    error: query.error,
    isNotFound: status === 404,
    isUnavailable: status === 503,
  };
}
