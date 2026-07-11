import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { PlanKind, PlanLite } from "../../../api/types";
import { FINALIZED_STATUSES, type PlansFilters } from "../types/filters";
import {
  MINE_LIMIT, annotateOverdue, filterOverdueMine, filterUrgent,
} from "../utils/mineFilters";
import { normalizePlansResponse } from "../utils/normalizePlansResponse";
import { filtersToServerParams } from "../utils/serializeFilters";

const REST_PAGE_SIZE_DEFAULT = 25;

/** Tie-breaker estable cuando dos plans comparten created_at exacto (poco
 *  probable en prod, pero ocurre en seeds/tests). id mayor = creado más
 *  tarde (auto-increment). */
function createdAtDescCmp(a: PlanLite, b: PlanLite): number {
  const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
  const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
  if (ta !== tb) return tb - ta;
  return b.id - a.id;
}

export interface UsePlansListParams {
  filters: PlansFilters;
  kindsOverride?: PlanKind[];
  /** Override opcional del `page_size` server-side. Default 25. */
  pageSize?: number;
}

export interface UsePlansListResult {
  items: PlanLite[];
  isLoading: boolean;
  isFetching: boolean;
  error: unknown;
  page: number;
  setPage: (next: number) => void;
  restTotal: number;
  restTotalPages: number;
  restPageSize: number;
  isMine: boolean;
  isMineUrgent: boolean;
  isMineOverdue: boolean;
}

/** Data fetching + filter + sort del listado de plans. Comparte lógica entre
 *  la vista tabla (PlansTable) y la vista cards (PlansCards).
 *
 *  Dos branches según `filters.view`:
 *   - `mine_urgent` / `mine_overdue`: una sola fetch `?mine_only=true` con
 *     `page_size=MINE_LIMIT`, anotamos overdue, aplicamos filterUrgent /
 *     filterOverdueMine + `q` client-side. Sin paginación offset.
 *   - `all` / `active` / `finalized`: fetch REST con offset pagination.
 *     Filtro por status según view + `q` client-side. Sort por created_at
 *     desc con tie-breaker por id.
 *
 *  IMPORTANTE (CLAUDE.md regla 23): el filtrado por status/kind/etc. sigue
 *  siendo server-side; el filtro client-side de `filters.view` sobre el
 *  branch REST opera solo dentro de la página actual — el `view` es UX,
 *  no acota la query. */
export function usePlansList({
  filters, kindsOverride, pageSize,
}: UsePlansListParams): UsePlansListResult {
  const isMineUrgent = filters.view === "mine_urgent";
  const isMineOverdue = filters.view === "mine_overdue";
  const isMine = isMineUrgent || isMineOverdue;

  const effectivePageSize = pageSize ?? REST_PAGE_SIZE_DEFAULT;

  const [page, setPage] = useState<number>(1);

  const overrideKey = kindsOverride ? kindsOverride.join(",") : "none";
  const filterKey = useMemo(
    () => `${JSON.stringify(filters)}|kinds:${overrideKey}|ps:${effectivePageSize}`,
    [filters, overrideKey, effectivePageSize],
  );

  useEffect(() => {
    setPage(1);
  }, [filterKey]);

  const restQuery = useQuery({
    queryKey: ["getListarPlans", filterKey, page],
    queryFn: async () => {
      const params = filtersToServerParams(filters, {
        page,
        page_size: effectivePageSize,
        kindsOverride,
      });
      const raw = (await mcp.get("/api/management/plans", { params })).data;
      return normalizePlansResponse(raw);
    },
    enabled: !isMine,
  });

  const mineQuery = useQuery({
    queryKey: [
      "getMisPlans",
      filters.status || "any",
      overrideKey !== "none" ? overrideKey : (filters.kinds.join(",") || "any"),
    ],
    queryFn: async () => {
      const params = filtersToServerParams(
        { ...filters, mine_only: true },
        { page: 1, page_size: MINE_LIMIT, kindsOverride },
      );
      const raw = (await mcp.get("/api/management/plans", { params })).data;
      return annotateOverdue(normalizePlansResponse(raw).items);
    },
    enabled: isMine,
  });

  const isLoading = isMine ? mineQuery.isLoading : restQuery.isLoading;
  const isFetching = isMine ? mineQuery.isFetching : restQuery.isFetching;
  const error = isMine ? mineQuery.error : restQuery.error;

  const items = useMemo(() => {
    if (isMineUrgent) {
      let arr = filterUrgent(mineQuery.data ?? []);
      const q = filters.q.trim().toLowerCase();
      if (q) arr = arr.filter((p) => p.title?.toLowerCase().includes(q));
      return arr;
    }
    if (isMineOverdue) {
      let arr = filterOverdueMine(mineQuery.data ?? []);
      const q = filters.q.trim().toLowerCase();
      if (q) arr = arr.filter((p) => p.title?.toLowerCase().includes(q));
      return arr;
    }
    let arr = restQuery.data?.items ?? [];
    if (filters.view === "active") {
      arr = arr.filter((p) => !FINALIZED_STATUSES.has(p.status));
    } else if (filters.view === "finalized") {
      arr = arr.filter((p) => FINALIZED_STATUSES.has(p.status));
    }
    const q = filters.q.trim().toLowerCase();
    if (q) arr = arr.filter((p) => p.title?.toLowerCase().includes(q));
    return [...arr].sort(createdAtDescCmp);
  }, [
    isMineUrgent, isMineOverdue, mineQuery.data,
    restQuery.data, filters.q, filters.view,
  ]);

  return {
    items,
    isLoading,
    isFetching,
    error,
    page,
    setPage,
    restTotal: restQuery.data?.total ?? 0,
    restTotalPages: restQuery.data?.total_pages ?? 1,
    restPageSize: restQuery.data?.page_size ?? effectivePageSize,
    isMine,
    isMineUrgent,
    isMineOverdue,
  };
}
