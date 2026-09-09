import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { mcp } from "../../../../../api/managementClient";
import type {
  PipelineRunOrderBy,
  PipelineRunsListResponse,
} from "../../../../../api/types";
import type { PipelineRunFilters } from "../types/pipelineCostFilters";
import {
  pipelineRunFiltersFingerprint,
  pipelineRunFiltersToServerParams,
} from "../utils/serializePipelineRunFilters";

const STALE_MS = 10_000;
/** Mismo motivo que en el summary: el espacio de keys es combinatorio
 *  (filtros × orderBy × página) y sin techo el cache crece con cada
 *  combinación que el user prueba. */
const GC_MS = 2 * 60_000;
/** Cadencia mientras hay al menos un ticket sin terminar.
 *
 *  Más relajado que los 5s del polling de builds BE a propósito: esto es una
 *  agregación pesada (el backend ordena en Python sobre todas las filas porque
 *  `totals` las necesita igual) y no hay ningún cronómetro en pantalla que
 *  justifique más tensión. */
const IN_FLIGHT_POLL_MS = 8_000;

export const DEFAULT_PIPELINE_RUNS_PAGE_SIZE = 25;

export interface PipelineRunsListResult {
  data: PipelineRunsListResponse | null;
  isLoading: boolean;
  isFetching: boolean;
  /** `true` cuando se está mostrando la página anterior mientras llega la
   *  nueva (`keepPreviousData`). Sirve para atenuar sin desmontar la tabla. */
  isPlaceholder: boolean;
  error: unknown;
}

/** `finished_at: null` = algún job del ticket sigue vivo. */
function hasRunInFlight(data: PipelineRunsListResponse | undefined): boolean {
  return (data?.items ?? []).some((r) => r.finished_at == null);
}

/** Query de la tabla de runs (`GET /pipeline/runs`).
 *
 *  `mcp.get` inline por el mismo criterio que el summary: un solo consumidor.
 *
 *  **No hay `build*` para la lista, y es deliberado.** Los items son ~1:1 con
 *  lo que dibuja la tabla: no hay agrupamiento, dedupe ni derivación no
 *  trivial que justifique una capa de modelo. Meterla sería una abstracción
 *  especulativa. El summary y el detalle sí la tienen porque sí derivan.
 *
 *  El prefijo de la query key (`getListarPipelineRuns`) es distinto del que
 *  usa el summary: si compartieran uno genérico, un `invalidateQueries` de uno
 *  tiraría el cache del otro. */
export function usePipelineRunsList(
  filters: PipelineRunFilters,
  orderBy: PipelineRunOrderBy,
  page: number,
  pageSize: number = DEFAULT_PIPELINE_RUNS_PAGE_SIZE,
): PipelineRunsListResult {
  const fingerprint = useMemo(
    () => pipelineRunFiltersFingerprint(filters),
    [filters],
  );

  const query = useQuery({
    queryKey: [
      "getListarPipelineRuns", fingerprint, orderBy, page, pageSize,
    ] as const,
    queryFn: async () => {
      // `orderBy` llega ya saneado desde `usePipelineRunFiltersUrl` — no se
      // re-valida acá: una sola fuente de verdad.
      const params = pipelineRunFiltersToServerParams(filters, "list", {
        orderBy,
        page,
        pageSize,
      });
      const res = await mcp.get<PipelineRunsListResponse>(
        "/api/management/pipeline/runs",
        { params },
      );
      return res.data;
    },
    staleTime: STALE_MS,
    gcTime: GC_MS,
    // Mantiene la página anterior en pantalla mientras llega la nueva: sin
    // esto, cada cambio de página o de orden parpadea a vacío.
    placeholderData: keepPreviousData,
    refetchInterval: (q) =>
      hasRunInFlight(q.state.data) ? IN_FLIGHT_POLL_MS : false,
  });

  return {
    data: query.data ?? null,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isPlaceholder: query.isPlaceholderData,
    error: query.error,
  };
}
