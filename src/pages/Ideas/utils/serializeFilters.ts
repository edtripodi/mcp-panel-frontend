import { IDEA_STATUS_VALUES, type IdeaStatus } from "../../../api/types";
import { EMPTY_FILTERS, type IdeaFilters } from "../types/filters";

// URL ⇄ IdeaFilters. Cada filter en su default se omite. Idéntico patrón al
// de /notes: view-mode (`?ui=`) NO se serializa acá — se maneja fuera de este
// helper para sobrevivir a "Limpiar filtros" (regla 6 del CLAUDE.md del repo).

function readPositiveInt(raw: string | null): string {
  if (!raw) return "";
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? String(n) : "";
}

export function filtersFromUrl(sp: URLSearchParams): IdeaFilters {
  const rawStatus = sp.get("status") ?? "";
  return {
    id: readPositiveInt(sp.get("id")),
    q: sp.get("q") ?? "",
    status: IDEA_STATUS_VALUES.includes(rawStatus as IdeaStatus)
      ? (rawStatus as IdeaStatus) : "",
    fe_project_slug: sp.get("fe_project_slug") ?? "",
    owner_team_role_slug: sp.get("owner_team_role_slug") ?? "",
  };
}

export function filtersToUrl(f: IdeaFilters): URLSearchParams {
  const sp = new URLSearchParams();
  if (f.id) sp.set("id", f.id);
  if (f.q) sp.set("q", f.q);
  if (f.status) sp.set("status", f.status);
  if (f.fe_project_slug) sp.set("fe_project_slug", f.fe_project_slug);
  if (f.owner_team_role_slug) sp.set("owner_team_role_slug", f.owner_team_role_slug);
  return sp;
}

/** Args para `GET /api/management/ideas`. El backend documenta `fe_project_slug`,
 *  `status`, `owner_team_role_slug` y `limit`. `id` y `q` se mandan igual —
 *  el server los ignora si no los soporta y el FE hace fallback client-side. */
export function filtersToServerParams(
  f: IdeaFilters,
): Record<string, string | number> {
  const params: Record<string, string | number> = {};
  if (f.id) params.id = Number(f.id);
  if (f.q) params.q = f.q;
  if (f.status) params.status = f.status;
  if (f.fe_project_slug) params.fe_project_slug = f.fe_project_slug;
  if (f.owner_team_role_slug) params.owner_team_role_slug = f.owner_team_role_slug;
  return params;
}

export { EMPTY_FILTERS };
