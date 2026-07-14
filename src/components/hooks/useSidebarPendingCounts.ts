import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { mcp } from "../../api/managementClient";
import type {
  PlanKind, PlanKindSummaryResponse,
} from "../../api/types";

const STALE_MS = 60_000;

/** Counts de "hay pendiente humano en esta sección" para pintar dots en
 *  los NavLinks del Layout. */
export interface SidebarPendingCounts {
  /** Non-terminal plans awaiting human (para el dot de /plans). Suma
   *  `plan` + `task`. */
  plans: number | undefined;
  /** Non-terminal bugs awaiting human (para el dot de /bugs). */
  bugs: number | undefined;
  /** Non-terminal feature_requests awaiting human (para el dot de
   *  /feature-requests). */
  featureRequests: number | undefined;
  /** Non-terminal directives awaiting human (para el dot de /directives). */
  directives: number | undefined;
}

function countFor(
  data: PlanKindSummaryResponse | undefined,
  kinds: PlanKind[],
): number {
  if (!data?.results) return 0;
  return data.results.reduce((s, r) => (
    kinds.includes(r.kind) ? s + r.awaiting_human : s
  ), 0);
}

/** Hook agregado que dispara UNA sola query a `plans/summary_by_kind`
 *  (FR MCP #1876) y suma por kind para los 4 dots del sidebar. Reemplaza
 *  el fan-out previo de 4 queries paralelas a `summary_by_scope` — mismo
 *  data, un round-trip. */
export function useSidebarPendingCounts(): SidebarPendingCounts {
  const q = useQuery({
    queryKey: ["useSidebarPendingCountsByKind"],
    queryFn: async () => (
      await mcp.get<PlanKindSummaryResponse>(
        "/api/management/plans/summary_by_kind",
        { params: { awaiting_human: true } },
      )
    ).data,
    staleTime: STALE_MS,
    refetchOnMount: false,
  });

  return useMemo(() => {
    if (!q.data) {
      return {
        plans: undefined,
        bugs: undefined,
        featureRequests: undefined,
        directives: undefined,
      };
    }
    return {
      plans: countFor(q.data, ["plan", "task"]),
      bugs: countFor(q.data, ["bug"]),
      featureRequests: countFor(q.data, ["feature_request"]),
      directives: countFor(q.data, ["directive"]),
    };
  }, [q.data]);
}
