import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { mcp } from "../../api/managementClient";
import type {
  PlanKind, PlanKindSummaryResponse,
} from "../../api/types";
import { usePipelineSummary } from "../../pages/Pipeline/hooks/usePipelineSummary";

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
  /** Jobs del pipeline con gate humano abierto (para el dot de /pipeline):
   *  suma `awaiting_answers` + `needs_human` cross-etapa. Excluye
   *  `in_progress` (el bot está trabajando, no requiere humano) y
   *  `finalized`. */
  pipeline: number | undefined;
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
 *  (FR MCP #1876) y suma por kind para los 4 dots de Plans/Bugs/FRs/
 *  Directivas del sidebar. Reemplaza el fan-out previo de 4 queries
 *  paralelas a `summary_by_scope` — mismo data, un round-trip.
 *
 *  Para el 5to dot (Pipeline) reusa `usePipelineSummary` que hace 1
 *  request agregado a `/api/management/pipeline/summary`. */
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

  const pipelineSummary = usePipelineSummary();

  return useMemo(() => {
    const pipeline = pipelineSummary.isLoading
      ? undefined
      : pipelineSummary.counts.awaiting_answers
        + pipelineSummary.counts.needs_human;

    if (!q.data) {
      return {
        plans: undefined,
        bugs: undefined,
        featureRequests: undefined,
        directives: undefined,
        pipeline,
      };
    }
    return {
      plans: countFor(q.data, ["plan", "task"]),
      bugs: countFor(q.data, ["bug"]),
      featureRequests: countFor(q.data, ["feature_request"]),
      directives: countFor(q.data, ["directive"]),
      pipeline,
    };
  }, [q.data, pipelineSummary.counts, pipelineSummary.isLoading]);
}
