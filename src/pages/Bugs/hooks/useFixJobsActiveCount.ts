import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { mcp } from "../../../api/managementClient";
import type { FixJobsSummaryResponse } from "../../../api/types";
import {
  EMPTY_JOB_FILTERS, type PipelineJobFilters,
} from "../../Pipeline/types/filters";
import {
  jobFiltersFingerprint,
  jobFiltersToServerParams,
} from "../../Pipeline/utils/serializePipelineFilters";

const STALE_MS = 60_000;

/** Statuses del `FixJob` que se consideran "terminales" (no-pendientes).
 *  `failed` NO cuenta como terminal — es un candidato a reintento. */
const TERMINAL_STATUSES = new Set<string>([
  "pushed", "abandoned", "merged",
]);

/** Count de fix_jobs "activos" (no terminales). Sirve para el badge de la
 *  tab "Auto-fix" en /bugs.
 *
 *  Consume `GET /api/management/fix_jobs/summary` (FR MCP #1876) — GROUP BY
 *  server-side, count exacto. Reemplaza el fan-out client-side previo con
 *  `?limit=200` (que caía en undercount con >200 items).
 *
 *  Acepta `PipelineJobFilters` completo (FR MCP #1963) — el summary
 *  reflejará el mismo subset que ve el usuario en el listado. Sin filtros
 *  cuenta el total global. */
export function useFixJobsActiveCount(
  filters: PipelineJobFilters = EMPTY_JOB_FILTERS,
): {
  count: number;
  isLoading: boolean;
} {
  const filtersFp = jobFiltersFingerprint(filters);

  const query = useQuery({
    queryKey: ["useFixJobsActiveCount", filtersFp],
    queryFn: async () => {
      // El summary agrupa por status → sacamos `status` del payload; el
      // resto del contrato (scope, sprint, outcome, last_error, etc.) aplica.
      const params = jobFiltersToServerParams(filters, "fix");
      delete params.status;
      return (
        await mcp.get<FixJobsSummaryResponse>(
          "/api/management/fix_jobs/summary", { params },
        )
      ).data;
    },
    staleTime: STALE_MS,
  });

  return useMemo(() => {
    const byStatus = query.data?.by_status ?? {};
    const active = Object.entries(byStatus).reduce(
      (acc, [status, count]) => acc + (TERMINAL_STATUSES.has(status) ? 0 : count),
      0,
    );
    return {
      count: active,
      isLoading: query.isLoading,
    };
  }, [query.data, query.isLoading]);
}
