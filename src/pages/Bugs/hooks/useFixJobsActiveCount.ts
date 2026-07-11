import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { mcp } from "../../../api/managementClient";
import type { FixJobsListResponse } from "../../../api/types";

const STALE_MS = 60_000;
const LIMIT = 200;

/** Statuses del `FixJob` que se consideran "terminales" (no-pendientes). */
const TERMINAL_STATUSES = new Set<string>([
  "pushed", "abandoned",
]);

/** Count de fix_jobs "activos" (no terminales). Sirve para el badge de la
 *  tab "Auto-fix" en /bugs. Same limitation que `useJobBucketCounts`: si
 *  hay >200 items, undercount — FR #1876 cubre el follow-up server-side.
 *
 *  Definición de terminal: `pushed` (PR ya abierto) + `abandoned` (dev lo
 *  descartó). `failed` NO cuenta como terminal — es un candidato a
 *  reintento. `queued`/`running`/`verifying` son claramente activos. */
export function useFixJobsActiveCount(): {
  count: number;
  isLoading: boolean;
  approx: boolean;
} {
  const query = useQuery({
    queryKey: ["useFixJobsActiveCount", LIMIT],
    queryFn: async () => (
      await mcp.get<FixJobsListResponse>(
        "/api/management/fix_jobs",
        { params: { limit: LIMIT } },
      )
    ).data,
    staleTime: STALE_MS,
  });

  return useMemo(() => {
    const jobs = query.data?.fix_jobs ?? [];
    const active = jobs.filter((j) => !TERMINAL_STATUSES.has(j.status));
    return {
      count: active.length,
      isLoading: query.isLoading,
      approx: jobs.length >= LIMIT,
    };
  }, [query.data, query.isLoading]);
}
