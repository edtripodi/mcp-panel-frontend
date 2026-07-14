import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { mcp } from "../../../api/managementClient";
import type { FixJobsSummaryResponse } from "../../../api/types";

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
 *  `?limit=200` (que caía en undercount con >200 items). */
export function useFixJobsActiveCount(): {
  count: number;
  isLoading: boolean;
} {
  const query = useQuery({
    queryKey: ["useFixJobsActiveCount"],
    queryFn: async () => (
      await mcp.get<FixJobsSummaryResponse>(
        "/api/management/fix_jobs/summary",
      )
    ).data,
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
