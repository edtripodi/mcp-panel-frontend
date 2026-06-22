import type { PlanLite } from "../../../api/types";

/** El endpoint `GET /api/management/plans` devuelve `{ items, next_cursor }`
 *  con cursor-based pagination. Aceptamos también `results` por compat y array
 *  crudo por defensa, normalizando a un único shape. */

export interface PlansPage {
  items: PlanLite[];
  next_cursor: string | null;
}

type RawPlansPage =
  | PlanLite[]
  | { items?: PlanLite[]; results?: PlanLite[]; next_cursor?: string | null };

export function normalizePlansResponse(raw: RawPlansPage): PlansPage {
  if (Array.isArray(raw)) {
    return { items: raw, next_cursor: null };
  }
  return {
    items: raw.items ?? raw.results ?? [],
    next_cursor: raw.next_cursor ?? null,
  };
}
