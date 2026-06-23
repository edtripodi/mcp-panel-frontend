import type { ScopeType } from "../../../api/types";

/** Filtros server-side de `GET /api/management/grants`. Sin filtros el
 *  endpoint devuelve solo los grants del caller (no requiere capability);
 *  con cualquier filtro requiere MANAGE_GRANTS sobre el scope o admin. */
export interface GrantsFiltersState {
  devEmail: string;
  scopeType: ScopeType | "";
  scopeId: string;
  capability: string;
  /** Default false: el back excluye expirados. */
  includeExpired: boolean;
}

export const EMPTY_GRANTS_FILTERS: GrantsFiltersState = {
  devEmail: "",
  scopeType: "",
  scopeId: "",
  capability: "",
  includeExpired: false,
};

export function hasActiveGrantsFilters(f: GrantsFiltersState): boolean {
  return (
    f.devEmail !== "" ||
    f.scopeType !== "" ||
    f.scopeId !== "" ||
    f.capability !== "" ||
    f.includeExpired
  );
}
