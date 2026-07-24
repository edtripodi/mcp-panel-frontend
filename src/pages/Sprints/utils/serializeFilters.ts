import type { SprintsFiltersState } from "../types/filters";

/** Traducción de un `SprintsFiltersState` a los query params que acepta
 *  `GET /api/management/sprints`. La lectura ⇄ URL vive en `paneState.ts`
 *  (multiplexor con params sufijados por pane). */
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
