import type { ScopeType, SprintStatus } from "../../../api/types";

/** Vista del Gantt:
 *  - `active`: sprints en estado `draft` o `active`.
 *  - `finalized`: sprints en estado `closed` o `cancelled`. */
export type SprintsView = "active" | "finalized";

/** Filtros server-side de `GET /api/management/sprints`. Mine-only es
 *  client-side (filtra contra `/sprints/mine`). `view` parte el dataset
 *  por status — también client-side, el endpoint acepta un único status. */
export interface SprintsFiltersState {
  view: SprintsView;
  status: SprintStatus | "";
  scopeType: ScopeType | "";
  scopeId: string;
  ownerTeamSlug: string;
  mineOnly: boolean;
}

export const EMPTY_SPRINTS_FILTERS: SprintsFiltersState = {
  view: "active",
  status: "",
  scopeType: "",
  scopeId: "",
  ownerTeamSlug: "",
  mineOnly: false,
};

/** `view` queda fuera: no es un filtro "limpiable", es la pestaña activa. */
export function hasActiveSprintsFilters(f: SprintsFiltersState): boolean {
  return (
    f.status !== "" ||
    f.scopeType !== "" ||
    f.scopeId !== "" ||
    f.ownerTeamSlug !== "" ||
    f.mineOnly
  );
}

/** Statuses válidos por vista. La vista parte el dataset en dos grupos
 *  disjuntos; el Status select se restringe a este subset. */
export const SPRINTS_VIEW_STATUSES: Record<SprintsView, readonly SprintStatus[]> = {
  active: ["draft", "active"],
  finalized: ["closed", "cancelled"],
};
