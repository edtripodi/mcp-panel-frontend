import {
  EMPTY_TEAMS_FILTERS, type TeamsFiltersState,
} from "../types/filters";

export function filtersFromUrl(sp: URLSearchParams): TeamsFiltersState {
  return {
    kind: sp.get("kind") ?? "",
  };
}

export function filtersToUrl(f: TeamsFiltersState): URLSearchParams {
  const sp = new URLSearchParams();
  if (f.kind) sp.set("kind", f.kind);
  return sp;
}

export function filtersToServerParams(
  f: TeamsFiltersState,
): Record<string, string> {
  const params: Record<string, string> = {};
  if (f.kind) params.kind = f.kind;
  return params;
}

export { EMPTY_TEAMS_FILTERS };
