import type {
  PlanKind, PlanPendingKind, PlanPriority, PlanStatus, ScopeType,
} from "../../../api/types";
import {
  PLAN_KIND_VALUES, PLAN_PENDING_KIND_VALUES,
  PLAN_PRIORITY_VALUES, PLAN_STATUS_VALUES,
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
  "all", "active", "finalized", "awaiting_human",
  "mine_urgent", "mine_overdue",
]);

function readPositiveInt(raw: string | null): string {
  if (!raw) return "";
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? String(n) : "";
}

function readIsoUtc(raw: string | null): string {
  if (!raw) return "";
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}

export function filtersFromUrl(sp: URLSearchParams): PlansFilters {
  const rawStatus = sp.get("status") ?? "";
  const rawScope = sp.get("scope_type") ?? "";
  const rawKinds = (sp.get("kinds") ?? "")
    .split(",").map((s) => s.trim()).filter(Boolean) as PlanKind[];
  const rawView = sp.get("view") ?? "";
  const rawPriority = sp.get("priority") ?? "";
  const view: PlansView = VALID_VIEWS.has(rawView as PlansView)
    ? (rawView as PlansView) : "all";
  const rawPending = sp.get("pending") ?? "";

  return {
    view,
    id: readPositiveInt(sp.get("id")),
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
    sprint_id: readPositiveInt(sp.get("sprint_id")),
    parent_plan_id: readPositiveInt(sp.get("parent_plan_id")),
    include_subplans: sp.get("include_subplans") === "1",
    created_since: readIsoUtc(sp.get("created_since")),
    created_until: readIsoUtc(sp.get("created_until")),
    deadline_since: readIsoUtc(sp.get("deadline_since")),
    deadline_until: readIsoUtc(sp.get("deadline_until")),
    q: sp.get("q") ?? "",
    awaiting_human: sp.get("awaiting") === "1",
    pending_action: PLAN_PENDING_KIND_VALUES.includes(rawPending as PlanPendingKind)
      ? (rawPending as PlanPendingKind) : "",
  };
}

export function filtersToUrl(f: PlansFilters): URLSearchParams {
  const sp = new URLSearchParams();
  // El view default (all) no va en URL — solo el cambio explícito.
  if (f.view !== "all") {
    sp.set("view", f.view);
  }
  if (f.id) sp.set("id", f.id);
  if (f.status) sp.set("status", f.status);
  if (f.kinds.length > 0) sp.set("kinds", f.kinds.join(","));
  if (f.priority) sp.set("priority", f.priority);
  if (f.team_role_slug) sp.set("team", f.team_role_slug);
  if (f.scope_type) sp.set("scope_type", f.scope_type);
  if (f.scope_id) sp.set("scope_id", f.scope_id);
  if (f.assignee_email) sp.set("assignee", f.assignee_email);
  if (f.mine_only) sp.set("mine", "1");
  if (f.only_top_level) sp.set("top_level", "1");
  if (f.sprint_id) sp.set("sprint_id", f.sprint_id);
  if (f.parent_plan_id) sp.set("parent_plan_id", f.parent_plan_id);
  if (f.include_subplans) sp.set("include_subplans", "1");
  if (f.created_since) sp.set("created_since", f.created_since);
  if (f.created_until) sp.set("created_until", f.created_until);
  if (f.deadline_since) sp.set("deadline_since", f.deadline_since);
  if (f.deadline_until) sp.set("deadline_until", f.deadline_until);
  if (f.q) sp.set("q", f.q);
  if (f.awaiting_human) sp.set("awaiting", "1");
  if (f.pending_action) sp.set("pending", f.pending_action);
  return sp;
}

/** Construye los params para `GET /api/management/plans`. Solo los campos
 *  que el backend soporta — `q` se aplica client-side.
 *
 *  Contrato confirmado empíricamente 2026-06-30 (sprint-39-track5):
 *  - **Paginación offset-based**: `?page=N&page_size=N`. Cap a 200,
 *    default 50. Respuesta `{items, page, page_size, total, total_pages,
 *    has_more}` (cursor-based legacy quedó deprecado).
 *  - **Filtro `id`** (#1409): `?id=N` salta al item puntual; el resto de
 *    los filtros queda sobre-escrito por la búsqueda. Valor inválido →
 *    0 items.
 *  - `kind_in` y `team_role_slugs` van como CSV (`?kind_in=bug,task`),
 *    NO como repeated keys.
 *  - Valores inválidos se ignoran silenciosamente; no devuelve error.
 *
 *  `kindsOverride` (opcional): si se provee, reemplaza por completo a
 *  `f.kinds` al armar `kind_in`. Lo usan /plans (para excluir bugs según
 *  view) y /bugs (para fijar `['bug']`). */
export function filtersToServerParams(
  f: PlansFilters,
  extras: {
    page: number;
    page_size: number;
    kindsOverride?: PlanKind[];
  },
): Record<string, string | number | boolean> {
  const params: Record<string, string | number | boolean> = {
    page: extras.page,
    page_size: extras.page_size,
  };
  // Cuando hay ID exacto, el server lo aplica directo (#1409). El resto
  // de los filtros se manda igual para que el usuario "vea" al menos el
  // estado del input — pero el BE ignora todo lo demás cuando hay id.
  if (f.id) params.id = Number(f.id);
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
  if (f.sprint_id) params.sprint_id = Number(f.sprint_id);
  if (f.parent_plan_id) params.parent_plan_id = Number(f.parent_plan_id);
  if (f.include_subplans) params.include_subplans = true;
  if (f.created_since) params.created_since = f.created_since;
  if (f.created_until) params.created_until = f.created_until;
  if (f.deadline_since) params.deadline_since = f.deadline_since;
  if (f.deadline_until) params.deadline_until = f.deadline_until;
  // El view "awaiting_human" fuerza el filtro server-side aunque el chip
  // homónimo esté apagado — la tab es el meta-toggle.
  if (f.awaiting_human || f.view === "awaiting_human") {
    params.awaiting_human = true;
  }
  if (f.pending_action) params.pending_action = f.pending_action;
  return params;
}

/** Params para `GET /api/management/plans/summary_by_scope` (FR #1548).
 *  Reusa los mismos filtros que `filtersToServerParams`; el endpoint no
 *  pagina (agrega server-side por `(scope_type, scope_id)`). `id` no se
 *  reenvía: la búsqueda por id es exacta y el summary por scope pierde
 *  sentido en ese caso. */
export function filtersToSummaryParams(
  f: PlansFilters,
  extras: { kindsOverride?: PlanKind[] } = {},
): Record<string, string | number | boolean> {
  const params: Record<string, string | number | boolean> = {};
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
  if (f.sprint_id) params.sprint_id = Number(f.sprint_id);
  if (f.parent_plan_id) params.parent_plan_id = Number(f.parent_plan_id);
  if (f.include_subplans) params.include_subplans = true;
  if (f.created_since) params.created_since = f.created_since;
  if (f.created_until) params.created_until = f.created_until;
  if (f.deadline_since) params.deadline_since = f.deadline_since;
  if (f.deadline_until) params.deadline_until = f.deadline_until;
  // El view "awaiting_human" fuerza el filtro server-side aunque el chip
  // homónimo esté apagado — la tab es el meta-toggle.
  if (f.awaiting_human || f.view === "awaiting_human") {
    params.awaiting_human = true;
  }
  if (f.pending_action) params.pending_action = f.pending_action;
  return params;
}

export { EMPTY_FILTERS };
