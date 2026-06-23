export type CatalogKind = "service" | "frontend_project";

export interface CatalogFiltersState {
  /** Qué lista mostrar: services o frontend_projects. */
  kind: CatalogKind;
  /** Filtro libre por slug/nombre/stack/dominio. Client-side: las listas
   *  del catálogo son chicas (<30 items) y los endpoints lite no aceptan
   *  filtros server-side. Excepción autorizada por CLAUDE.md regla 23. */
  search: string;
}

export const EMPTY_CATALOG_FILTERS: CatalogFiltersState = {
  kind: "service",
  search: "",
};

export function hasActiveCatalogFilters(f: CatalogFiltersState): boolean {
  return f.search.trim() !== "";
}
