import type {
  PlanKind, PlanPriority, PlanStatus, ScopeType,
} from "../../../api/types";
import {
  PLAN_KIND_VALUES, PLAN_PRIORITY_VALUES, PLAN_STATUS_VALUES,
} from "../../../api/types";
import {
  EMPTY_FILTERS, type PlansFilters, type PlansView,
} from "../types/filters";

// URL ⇄ PlansFilters. Acotado a los keys del enum para defendernos
// de querystrings inválidos. Cuando un filtro está en su default se omite
// (URL queda limpia).

const VALID_SCOPE_TYPES = new Set<ScopeType>([
  "service", "frontend_project", "cross", "global",
]);

const VALID_VIEWS = new Set<PlansView>([
  "all", "active", "finalized", "mine_urgent", "mine_overdue",
]);

export function filtersFromUrl(sp: URLSearchParams): PlansFilters {
  const rawStatus = sp.get("status") ?? "";
  const rawScope = sp.get("scope_type") ?? "";
  const rawKinds = (sp.get("kinds") ?? "")
    .split(",").map((s) => s.trim()).filter(Boolean) as PlanKind[];
  const rawView = sp.get("view") ?? "";
  const rawPriority = sp.get("priority") ?? "";
  const view: PlansView = VALID_VIEWS.has(rawView as PlansView)
    ? (rawView as PlansView) : "all";

  return {
    view,
    status: PLAN_STATUS_VALUES.includes(rawStatus as PlanStatus)
      ? (rawStatus as PlanStatus) : "",
    kinds: rawKinds.filter((k) => PLAN_KIND_VALUES.includes(k)),
    priority: PLAN_PRIORITY_VALUES.includes(rawPriority as PlanPriority)
      ? (rawPriority as PlanPriority) : "",
    team_role_slug: sp.get("team") ?? "",
    scope_type: VALID_SCOPE_TYPES.has(rawScope as ScopeType)
      ? (rawScope as ScopeType) : "",
    scope_id: sp.get("scope_id") ?? "",
    assignee_email: sp.get("assignee") ?? "",
    mine_only: sp.get("mine") === "1",
    only_top_level: sp.get("top_level") === "1",
    q: sp.get("q") ?? "",
  };
}

export function filtersToUrl(f: PlansFilters): URLSearchParams {
  const sp = new URLSearchParams();
  // El view default (all) no va en URL — solo el cambio explícito.
  if (f.view !== "all") {
    sp.set("view", f.view);
  }
  if (f.status) sp.set("status", f.status);
  if (f.kinds.length > 0) sp.set("kinds", f.kinds.join(","));
  if (f.priority) sp.set("priority", f.priority);
  if (f.team_role_slug) sp.set("team", f.team_role_slug);
  if (f.scope_type) sp.set("scope_type", f.scope_type);
  if (f.scope_id) sp.set("scope_id", f.scope_id);
  if (f.assignee_email) sp.set("assignee", f.assignee_email);
  if (f.mine_only) sp.set("mine", "1");
  if (f.only_top_level) sp.set("top_level", "1");
  if (f.q) sp.set("q", f.q);
  return sp;
}

/** Construye los params para `GET /api/management/plans`. Solo los campos
 *  que el backend soporta — `q` se aplica client-side.
 *
 *  Contrato confirmado vía `get_endpoint_context(1430)`:
 *  - `kind_in` y `team_role_slugs` van como CSV (`?kind_in=bug,task`), NO
 *    como repeated keys (axios serializaría arrays con `?k=a&k=b`).
 *  - Valores inválidos se ignoran silenciosamente; no devuelve error.
 *  - `limit` clamped a 200 (default 50).
 *
 *  `kindsOverride` (opcional): si se provee, reemplaza por completo a
 *  `f.kinds` al armar `kind_in`. Lo usan /plans (para excluir bugs según
 *  view) y /bugs (para fijar `['bug']`). */
export function filtersToServerParams(
  f: PlansFilters,
  extras: { limit: number; cursor?: string; kindsOverride?: PlanKind[] },
): Record<string, string | number | boolean> {
  const params: Record<string, string | number | boolean> = {
    limit: extras.limit,
  };
  if (extras.cursor) params.cursor = extras.cursor;
  if (f.status) params.status = f.status;
  const effectiveKinds = extras.kindsOverride ?? f.kinds;
  if (effectiveKinds.length > 0) params.kind_in = effectiveKinds.join(",");
  if (f.priority) params.priority = f.priority;
  if (f.team_role_slug) params.team_role_slugs = f.team_role_slug;
  if (f.scope_type) params.scope_type = f.scope_type;
  if (f.scope_id) params.scope_id = f.scope_id;
  if (f.assignee_email) params.assignee_email = f.assignee_email;
  if (f.mine_only) params.mine_only = true;
  if (f.only_top_level) params.only_top_level = true;
  return params;
}

export { EMPTY_FILTERS };
