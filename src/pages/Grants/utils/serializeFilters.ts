import type { ScopeType } from "../../../api/types";
import { VALID_SCOPE_TYPES } from "../../../api/types";
import {
  EMPTY_GRANTS_FILTERS, type GrantsFiltersState,
} from "../types/filters";

const VALID_SCOPE_TYPES_RO = VALID_SCOPE_TYPES as readonly string[];

export function filtersFromUrl(sp: URLSearchParams): GrantsFiltersState {
  const rawScopeType = sp.get("scope_type") ?? "";
  return {
    devEmail: sp.get("dev_email") ?? "",
    scopeType: VALID_SCOPE_TYPES_RO.includes(rawScopeType)
      ? (rawScopeType as ScopeType) : "",
    scopeId: sp.get("scope_id") ?? "",
    capability: sp.get("capability") ?? "",
    includeExpired: sp.get("include_expired") === "true",
  };
}

export function filtersToUrl(f: GrantsFiltersState): URLSearchParams {
  const sp = new URLSearchParams();
  if (f.devEmail) sp.set("dev_email", f.devEmail);
  if (f.scopeType) sp.set("scope_type", f.scopeType);
  if (f.scopeId) sp.set("scope_id", f.scopeId);
  if (f.capability) sp.set("capability", f.capability);
  if (f.includeExpired) sp.set("include_expired", "true");
  return sp;
}

export function filtersToServerParams(
  f: GrantsFiltersState,
): Record<string, string> {
  const params: Record<string, string> = {};
  if (f.devEmail) params.dev_email = f.devEmail;
  if (f.scopeType) params.scope_type = f.scopeType;
  if (f.scopeId) params.scope_id = f.scopeId;
  if (f.capability) params.capability = f.capability;
  if (f.includeExpired) params.include_expired = "true";
  return params;
}

export { EMPTY_GRANTS_FILTERS };
