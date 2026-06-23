import type { ScopeType, SprintStatus } from "../../../api/types";
import { SPRINT_STATUS_VALUES } from "../../../api/labels";
import { VALID_SCOPE_TYPES } from "../../../api/types";
import {
  EMPTY_SPRINTS_FILTERS, type SprintsFiltersState,
} from "../types/filters";

const STATUSES_RO = SPRINT_STATUS_VALUES as readonly string[];
const SCOPES_RO = VALID_SCOPE_TYPES as readonly string[];

export function filtersFromUrl(sp: URLSearchParams): SprintsFiltersState {
  const rawStatus = sp.get("status") ?? "";
  const rawScope = sp.get("scope_type") ?? "";
  return {
    status: STATUSES_RO.includes(rawStatus) ? (rawStatus as SprintStatus) : "",
    scopeType: SCOPES_RO.includes(rawScope) ? (rawScope as ScopeType) : "",
    scopeId: sp.get("scope_id") ?? "",
    ownerTeamSlug: sp.get("owner_team") ?? "",
    mineOnly: sp.get("mine") === "true",
  };
}

export function filtersToUrl(f: SprintsFiltersState): URLSearchParams {
  const sp = new URLSearchParams();
  if (f.status) sp.set("status", f.status);
  if (f.scopeType) sp.set("scope_type", f.scopeType);
  if (f.scopeId) sp.set("scope_id", f.scopeId);
  if (f.ownerTeamSlug) sp.set("owner_team", f.ownerTeamSlug);
  if (f.mineOnly) sp.set("mine", "true");
  return sp;
}

export function filtersToServerParams(
  f: SprintsFiltersState,
): Record<string, string> {
  const params: Record<string, string> = {};
  if (f.status) params.status = f.status;
  if (f.scopeType) params.scope_type = f.scopeType;
  if (f.scopeId) params.scope_id = f.scopeId;
  if (f.ownerTeamSlug) params.owner_team_role_slug = f.ownerTeamSlug;
  return params;
}

export { EMPTY_SPRINTS_FILTERS };
