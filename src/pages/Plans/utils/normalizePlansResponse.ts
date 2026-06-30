import type { PlanLite } from "../../../api/types";

/** Shape canónico tras migración a paginación offset (#1421 / sprint-39).
 *  `GET /api/management/plans` devuelve:
 *  `{ items, page, page_size, total, total_pages, has_more }`. */
export interface PlansPage {
  items: PlanLite[];
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
  has_more: boolean;
}

type RawPlansPage =
  | PlanLite[]
  | {
    items?: PlanLite[];
    results?: PlanLite[];
    page?: number;
    page_size?: number;
    total?: number;
    total_pages?: number;
    has_more?: boolean;
    /** Fallback defensivo: BE legacy / endpoints fuera de /plans que
     *  todavía no migraron. Lo aceptamos para no romper aunque hoy /plans
     *  no lo devuelve. */
    next_cursor?: string | null;
  };

export function normalizePlansResponse(raw: RawPlansPage): PlansPage {
  if (Array.isArray(raw)) {
    return {
      items: raw,
      page: 1,
      page_size: raw.length,
      total: raw.length,
      total_pages: 1,
      has_more: false,
    };
  }
  const items = raw.items ?? raw.results ?? [];
  return {
    items,
    page: raw.page ?? 1,
    page_size: raw.page_size ?? items.length,
    total: raw.total ?? items.length,
    total_pages: raw.total_pages ?? 1,
    has_more: raw.has_more ?? false,
  };
}
