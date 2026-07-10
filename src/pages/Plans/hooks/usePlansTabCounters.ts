import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { mcp } from "../../../api/managementClient";
import type {
  PlanKind, PlanScopeSummaryResponse,
} from "../../../api/types";
import type { PlansFilters, PlansView } from "../types/filters";
import {
  MINE_LIMIT, annotateOverdue, filterOverdueMine, filterUrgent,
} from "../utils/mineFilters";
import { normalizePlansResponse } from "../utils/normalizePlansResponse";
import {
  filtersToServerParams, filtersToSummaryParams,
} from "../utils/serializeFilters";

const STALE_MS = 60_000;

/** Counts por tab de `PlansViewTabs` — pinta el badge al lado de cada label.
 *
 *  Estrategia:
 *  - Se strippean del filter set los params view-derivados (status,
 *    awaiting_human, pending_action) para que los counts reflejen "qué
 *    verías si clickeás esa tab" y no "qué queda cuando aplico view=X sobre
 *    el filter view=Y". El resto de los filtros del user se respeta.
 *  - **1 sola fetch a `summary_by_scope`** cubre Todos / Activos /
 *    Finalizados / Acción pendiente (4 de 6 tabs) sumando cross-scope
 *    `total` / `open` / `finalized` / `awaiting_human`.
 *  - **1 sola fetch a `/plans?mine_only=true`** cubre Mis urgentes / Mis
 *    vencidos aplicando los mismos helpers client-side que usa `PlansTable`
 *    (`filterUrgent` / `filterOverdueMine`).
 *
 *  `cacheNamespace` separa el cache de las 4 secciones (plans/bugs/directives/
 *  feature-requests) para que los kinds distintos no colisionen. */
export interface PlansTabCounters {
  counts: Partial<Record<PlansView, number>>;
  isLoading: boolean;
}

export function usePlansTabCounters(
  filters: PlansFilters,
  kinds: PlanKind[],
  cacheNamespace: string,
): PlansTabCounters {
  // Base filters = actuales, pero sin params view-derivados. Copia además
  // `view: "all"` (irrelevante server-side; sirve para desactivar el
  // "force awaiting_human" del serializer cuando la tab activa era esa).
  const baseFilters = useMemo<PlansFilters>(() => ({
    ...filters,
    view: "all",
    status: "",
    awaiting_human: false,
    pending_action: "",
  }), [filters]);

  const kindsKey = kinds.join(",");
  const baseKey = useMemo(
    () => JSON.stringify({
      priority: baseFilters.priority,
      scope_type: baseFilters.scope_type,
      scope_id: baseFilters.scope_id,
      team_role_slug: baseFilters.team_role_slug,
      assignee_email: baseFilters.assignee_email,
      mine_only: baseFilters.mine_only,
      only_top_level: baseFilters.only_top_level,
      sprint_id: baseFilters.sprint_id,
      parent_plan_id: baseFilters.parent_plan_id,
      include_subplans: baseFilters.include_subplans,
      created_since: baseFilters.created_since,
      created_until: baseFilters.created_until,
      deadline_since: baseFilters.deadline_since,
      deadline_until: baseFilters.deadline_until,
    }),
    [baseFilters],
  );

  const summaryQuery = useQuery({
    queryKey: [
      "usePlansTabCounters:summary", cacheNamespace, kindsKey, baseKey,
    ],
    queryFn: async () => {
      const params = filtersToSummaryParams(baseFilters, { kindsOverride: kinds });
      const { data } = await mcp.get<PlanScopeSummaryResponse>(
        "/api/management/plans/summary_by_scope",
        { params },
      );
      return data;
    },
    staleTime: STALE_MS,
  });

  const mineQuery = useQuery({
    queryKey: [
      "usePlansTabCounters:mine", cacheNamespace, kindsKey, baseKey,
    ],
    queryFn: async () => {
      const params = filtersToServerParams(
        { ...baseFilters, mine_only: true },
        { page: 1, page_size: MINE_LIMIT, kindsOverride: kinds },
      );
      const raw = (await mcp.get("/api/management/plans", { params })).data;
      return annotateOverdue(normalizePlansResponse(raw).items);
    },
    staleTime: STALE_MS,
  });

  const counts = useMemo<Partial<Record<PlansView, number>>>(() => {
    const c: Partial<Record<PlansView, number>> = {};
    const rows = summaryQuery.data?.results;
    if (rows) {
      c.all = rows.reduce((s, r) => s + r.total, 0);
      c.active = rows.reduce((s, r) => s + r.open, 0);
      c.finalized = rows.reduce((s, r) => s + r.finalized, 0);
      c.awaiting_human = rows.reduce((s, r) => s + (r.awaiting_human ?? 0), 0);
    }
    if (mineQuery.data) {
      c.mine_urgent = filterUrgent(mineQuery.data).length;
      c.mine_overdue = filterOverdueMine(mineQuery.data).length;
    }
    return c;
  }, [summaryQuery.data, mineQuery.data]);

  return {
    counts,
    isLoading: summaryQuery.isLoading || mineQuery.isLoading,
  };
}
