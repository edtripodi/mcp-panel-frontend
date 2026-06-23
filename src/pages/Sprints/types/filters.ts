import type { ScopeType, SprintStatus } from "../../../api/types";

/** Filtros server-side de `GET /api/management/sprints`. Mine-only es
 *  client-side (filtra contra `/sprints/mine`). */
export interface SprintsFiltersState {
  status: SprintStatus | "";
  scopeType: ScopeType | "";
  scopeId: string;
  ownerTeamSlug: string;
  mineOnly: boolean;
}

export const EMPTY_SPRINTS_FILTERS: SprintsFiltersState = {
  status: "",
  scopeType: "",
  scopeId: "",
  ownerTeamSlug: "",
  mineOnly: false,
};

export function hasActiveSprintsFilters(f: SprintsFiltersState): boolean {
  return (
    f.status !== "" ||
    f.scopeType !== "" ||
    f.scopeId !== "" ||
    f.ownerTeamSlug !== "" ||
    f.mineOnly
  );
}
