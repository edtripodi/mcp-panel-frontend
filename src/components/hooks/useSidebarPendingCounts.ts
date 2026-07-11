import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { mcp } from "../../api/managementClient";
import type {
  PlanKind, PlanScopeSummaryResponse,
} from "../../api/types";

const STALE_MS = 60_000;

/** Endpoints layer para "hay pendiente humano en esta sección". Se dispara
 *  desde el Layout para pintar dots en cada NavLink. Cada query es magra
 *  (`summary_by_scope` agrega server-side), y con `staleTime` 60s ni siquiera
 *  se re-dispara al navegar entre páginas. */
export interface SidebarPendingCounts {
  /** Non-terminal plans (para el dot de /plans). */
  plans: number | undefined;
  /** Non-terminal bugs (para el dot de /bugs). */
  bugs: number | undefined;
  /** Non-terminal feature_requests (para el dot de /feature-requests). */
  featureRequests: number | undefined;
  /** Non-terminal directives (para el dot de /directives). */
  directives: number | undefined;
}

const PLAN_KINDS: PlanKind[] = ["plan", "task"];
const BUG_KINDS: PlanKind[] = ["bug"];
const FR_KINDS: PlanKind[] = ["feature_request"];
const DIRECTIVE_KINDS: PlanKind[] = ["directive"];

/** Suma `awaiting_human` cross-scope del summary. Sirve como fallback
 *  robusto: si `awaiting_human` está en null (backend viejo), cae a 0. */
function sumAwaitingHuman(data: PlanScopeSummaryResponse | undefined): number {
  if (!data?.results) return 0;
  return data.results.reduce((s, r) => s + (r.awaiting_human ?? 0), 0);
}

function useSectionPending(kinds: PlanKind[], cacheKey: string) {
  const q = useQuery({
    queryKey: [
      "useSidebarPending",
      cacheKey,
      kinds.join(","),
    ],
    queryFn: async () => {
      const params: Record<string, string | number | boolean> = {
        awaiting_human: true,
        kind_in: kinds.join(","),
      };
      return (
        await mcp.get<PlanScopeSummaryResponse>(
          "/api/management/plans/summary_by_scope",
          { params },
        )
      ).data;
    },
    staleTime: STALE_MS,
    refetchOnMount: false,
  });
  return q;
}

/** Hook agregado que dispara 4 queries (una por sección) y devuelve el
 *  count de items con `awaiting_human=true` de cada kind. Los NavLinks del
 *  Layout renderizan un dot cuando el count > 0. */
export function useSidebarPendingCounts(): SidebarPendingCounts {
  const plans = useSectionPending(PLAN_KINDS, "plans");
  const bugs = useSectionPending(BUG_KINDS, "bugs");
  const frs = useSectionPending(FR_KINDS, "feature-requests");
  const dirs = useSectionPending(DIRECTIVE_KINDS, "directives");

  return useMemo(() => ({
    plans: plans.data ? sumAwaitingHuman(plans.data) : undefined,
    bugs: bugs.data ? sumAwaitingHuman(bugs.data) : undefined,
    featureRequests: frs.data ? sumAwaitingHuman(frs.data) : undefined,
    directives: dirs.data ? sumAwaitingHuman(dirs.data) : undefined,
  }), [plans.data, bugs.data, frs.data, dirs.data]);
}
