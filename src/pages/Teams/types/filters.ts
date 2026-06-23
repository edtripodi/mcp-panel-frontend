/** Filtros server-side de `GET /api/management/teams`. El back acepta
 *  un único filtro opcional `kind`; el resto es agrupación visual. */
export interface TeamsFiltersState {
  /** Slug del team_kind. "" = todos los tipos. */
  kind: string;
}

export const EMPTY_TEAMS_FILTERS: TeamsFiltersState = {
  kind: "",
};

export function hasActiveTeamsFilters(f: TeamsFiltersState): boolean {
  return f.kind !== "";
}
