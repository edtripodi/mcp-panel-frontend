import {
  EMPTY_CATALOG_FILTERS,
  type CatalogFiltersState,
  type CatalogKind,
} from "../types/filters";

const VALID_KINDS: CatalogKind[] = ["service", "frontend_project"];

function parseKind(raw: string | null): CatalogKind {
  return VALID_KINDS.includes(raw as CatalogKind)
    ? (raw as CatalogKind)
    : EMPTY_CATALOG_FILTERS.kind;
}

export function filtersFromUrl(sp: URLSearchParams): CatalogFiltersState {
  return {
    kind: parseKind(sp.get("kind")),
    search: sp.get("q") ?? "",
  };
}

export function filtersToUrl(f: CatalogFiltersState): URLSearchParams {
  const sp = new URLSearchParams();
  if (f.kind !== EMPTY_CATALOG_FILTERS.kind) sp.set("kind", f.kind);
  if (f.search) sp.set("q", f.search);
  return sp;
}

export { EMPTY_CATALOG_FILTERS };
