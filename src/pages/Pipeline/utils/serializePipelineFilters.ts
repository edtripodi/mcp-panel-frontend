import {
  PLAN_PENDING_KIND_VALUES,
  PLAN_PRIORITY_VALUES,
  PLAN_STATUS_VALUES,
  VALID_SCOPE_TYPES,
  type PlanPendingKind,
  type PlanPriority,
  type PlanStatus,
  type ScopeType,
} from "../../../api/types";
import type { PlansFilters } from "../../Plans/types/filters";
import {
  EMPTY_JOB_FILTERS, type PipelineJobFilters,
} from "../types/filters";

/** Prefijo de todos los query params del pipeline en URL. Evita colisiones
 *  con `?service_slug=` / `?status=` de otras vistas. */
const PARAM_PREFIX = "job_";

const PARAMS = {
  service: `${PARAM_PREFIX}service`,
  status: `${PARAM_PREFIX}status`,
  plan_ids: `${PARAM_PREFIX}plan_ids`,
  scope_type: `${PARAM_PREFIX}scope_type`,
  scope_id: `${PARAM_PREFIX}scope_id`,
  req_since: `${PARAM_PREFIX}req_since`,
  req_until: `${PARAM_PREFIX}req_until`,
  fin_since: `${PARAM_PREFIX}fin_since`,
  fin_until: `${PARAM_PREFIX}fin_until`,
  author: `${PARAM_PREFIX}author`,
  assignee: `${PARAM_PREFIX}assignee`,
  team: `${PARAM_PREFIX}team`,
  sprint: `${PARAM_PREFIX}sprint`,
  last_error: `${PARAM_PREFIX}last_err`,
  outcome: `${PARAM_PREFIX}outcome`,
  classification: `${PARAM_PREFIX}class`,
  awaiting_kind: `${PARAM_PREFIX}await`,
  // FR MCP #2003 — filtros del plan asociado.
  plan_status: `${PARAM_PREFIX}pstatus`,
  plan_priority: `${PARAM_PREFIX}pprio`,
  mine_only: `${PARAM_PREFIX}mine`,
  only_top_level: `${PARAM_PREFIX}top`,
  parent_plan_id: `${PARAM_PREFIX}parent`,
  include_subplans: `${PARAM_PREFIX}subs`,
  created_since: `${PARAM_PREFIX}created_since`,
  created_until: `${PARAM_PREFIX}created_until`,
  deadline_since: `${PARAM_PREFIX}deadline_since`,
  deadline_until: `${PARAM_PREFIX}deadline_until`,
  awaiting_human: `${PARAM_PREFIX}await_hum`,
  pending_action: `${PARAM_PREFIX}pending`,
} as const;

const isScopeType = (s: string): s is ScopeType =>
  (VALID_SCOPE_TYPES as readonly string[]).includes(s);

const isPlanStatus = (s: string): s is PlanStatus =>
  (PLAN_STATUS_VALUES as readonly string[]).includes(s);

const isPlanPriority = (s: string): s is PlanPriority =>
  (PLAN_PRIORITY_VALUES as readonly string[]).includes(s);

const isPendingKind = (s: string): s is PlanPendingKind =>
  (PLAN_PENDING_KIND_VALUES as readonly string[]).includes(s);

function parseIntList(raw: string | null): number[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((x) => Number.parseInt(x.trim(), 10))
    .filter((n) => Number.isFinite(n) && n > 0);
}

function parseStringList(raw: string | null): string[] {
  if (!raw) return [];
  return raw.split(",").map((x) => x.trim()).filter(Boolean);
}

/** Hidrata filtros desde la URL. Los params `job_*` viven agrupados; el
 *  resto de query params (stage, bucket, ui, job, focusPlanId) los maneja
 *  el consumer. */
export function jobFiltersFromUrl(
  sp: URLSearchParams,
): PipelineJobFilters {
  const rawScope = sp.get(PARAMS.scope_type);
  const rawPlanStatus = sp.get(PARAMS.plan_status);
  const rawPlanPriority = sp.get(PARAMS.plan_priority);
  const rawPending = sp.get(PARAMS.pending_action);
  return {
    ...EMPTY_JOB_FILTERS,
    service_slug: sp.get(PARAMS.service) ?? "",
    status: sp.get(PARAMS.status) ?? "",
    plan_ids: parseIntList(sp.get(PARAMS.plan_ids)),
    scope_type: rawScope && isScopeType(rawScope) ? rawScope : "",
    scope_id: sp.get(PARAMS.scope_id) ?? "",
    requested_at_since: sp.get(PARAMS.req_since) ?? "",
    requested_at_until: sp.get(PARAMS.req_until) ?? "",
    finished_at_since: sp.get(PARAMS.fin_since) ?? "",
    finished_at_until: sp.get(PARAMS.fin_until) ?? "",
    author_dev_email: sp.get(PARAMS.author) ?? "",
    assignee_dev_email: sp.get(PARAMS.assignee) ?? "",
    assigned_team_role_slug: sp.get(PARAMS.team) ?? "",
    sprint_id: sp.get(PARAMS.sprint) ?? "",
    plan_status: rawPlanStatus && isPlanStatus(rawPlanStatus) ? rawPlanStatus : "",
    plan_priority: rawPlanPriority && isPlanPriority(rawPlanPriority) ? rawPlanPriority : "",
    mine_only: sp.get(PARAMS.mine_only) === "1",
    only_top_level: sp.get(PARAMS.only_top_level) === "1",
    parent_plan_id: sp.get(PARAMS.parent_plan_id) ?? "",
    include_subplans: sp.get(PARAMS.include_subplans) === "1",
    created_since: sp.get(PARAMS.created_since) ?? "",
    created_until: sp.get(PARAMS.created_until) ?? "",
    deadline_since: sp.get(PARAMS.deadline_since) ?? "",
    deadline_until: sp.get(PARAMS.deadline_until) ?? "",
    awaiting_human: sp.get(PARAMS.awaiting_human) === "1",
    pending_action: rawPending && isPendingKind(rawPending) ? rawPending : "",
    last_error: parseStringList(sp.get(PARAMS.last_error)),
    outcome: (sp.get(PARAMS.outcome) as PipelineJobFilters["outcome"]) ?? "",
    classification: parseStringList(sp.get(PARAMS.classification)),
    awaiting_kind: sp.get(PARAMS.awaiting_kind) ?? "",
  };
}

/** Aplica los filtros al `URLSearchParams` (mutando). Retorna el mismo
 *  objeto para encadenar. Los valores vacíos se `delete` — la URL queda
 *  limpia. NO toca params no-`job_*`. */
export function jobFiltersToUrl(
  sp: URLSearchParams,
  f: PipelineJobFilters,
): URLSearchParams {
  // Cross-endpoint
  if (f.service_slug) sp.set(PARAMS.service, f.service_slug);
  else sp.delete(PARAMS.service);
  if (f.status) sp.set(PARAMS.status, f.status);
  else sp.delete(PARAMS.status);
  if (f.plan_ids.length > 0) sp.set(PARAMS.plan_ids, f.plan_ids.join(","));
  else sp.delete(PARAMS.plan_ids);
  if (f.scope_type) sp.set(PARAMS.scope_type, f.scope_type);
  else sp.delete(PARAMS.scope_type);
  if (f.scope_id) sp.set(PARAMS.scope_id, f.scope_id);
  else sp.delete(PARAMS.scope_id);
  if (f.requested_at_since) sp.set(PARAMS.req_since, f.requested_at_since);
  else sp.delete(PARAMS.req_since);
  if (f.requested_at_until) sp.set(PARAMS.req_until, f.requested_at_until);
  else sp.delete(PARAMS.req_until);
  if (f.finished_at_since) sp.set(PARAMS.fin_since, f.finished_at_since);
  else sp.delete(PARAMS.fin_since);
  if (f.finished_at_until) sp.set(PARAMS.fin_until, f.finished_at_until);
  else sp.delete(PARAMS.fin_until);
  if (f.author_dev_email) sp.set(PARAMS.author, f.author_dev_email);
  else sp.delete(PARAMS.author);
  if (f.assignee_dev_email) sp.set(PARAMS.assignee, f.assignee_dev_email);
  else sp.delete(PARAMS.assignee);
  if (f.assigned_team_role_slug) sp.set(PARAMS.team, f.assigned_team_role_slug);
  else sp.delete(PARAMS.team);
  if (f.sprint_id) sp.set(PARAMS.sprint, f.sprint_id);
  else sp.delete(PARAMS.sprint);
  if (f.last_error.length > 0) sp.set(PARAMS.last_error, f.last_error.join(","));
  else sp.delete(PARAMS.last_error);
  if (f.outcome) sp.set(PARAMS.outcome, f.outcome);
  else sp.delete(PARAMS.outcome);
  if (f.classification.length > 0) sp.set(PARAMS.classification, f.classification.join(","));
  else sp.delete(PARAMS.classification);
  if (f.awaiting_kind) sp.set(PARAMS.awaiting_kind, f.awaiting_kind);
  else sp.delete(PARAMS.awaiting_kind);
  // FR MCP #2003
  if (f.plan_status) sp.set(PARAMS.plan_status, f.plan_status);
  else sp.delete(PARAMS.plan_status);
  if (f.plan_priority) sp.set(PARAMS.plan_priority, f.plan_priority);
  else sp.delete(PARAMS.plan_priority);
  if (f.mine_only) sp.set(PARAMS.mine_only, "1");
  else sp.delete(PARAMS.mine_only);
  if (f.only_top_level) sp.set(PARAMS.only_top_level, "1");
  else sp.delete(PARAMS.only_top_level);
  if (f.parent_plan_id) sp.set(PARAMS.parent_plan_id, f.parent_plan_id);
  else sp.delete(PARAMS.parent_plan_id);
  if (f.include_subplans) sp.set(PARAMS.include_subplans, "1");
  else sp.delete(PARAMS.include_subplans);
  if (f.created_since) sp.set(PARAMS.created_since, f.created_since);
  else sp.delete(PARAMS.created_since);
  if (f.created_until) sp.set(PARAMS.created_until, f.created_until);
  else sp.delete(PARAMS.created_until);
  if (f.deadline_since) sp.set(PARAMS.deadline_since, f.deadline_since);
  else sp.delete(PARAMS.deadline_since);
  if (f.deadline_until) sp.set(PARAMS.deadline_until, f.deadline_until);
  else sp.delete(PARAMS.deadline_until);
  if (f.awaiting_human) sp.set(PARAMS.awaiting_human, "1");
  else sp.delete(PARAMS.awaiting_human);
  if (f.pending_action) sp.set(PARAMS.pending_action, f.pending_action);
  else sp.delete(PARAMS.pending_action);
  return sp;
}

/** Etapa target para elegir el subset de filtros que aplican. Los
 *  específicos (`outcome`, `classification`, `awaiting_kind`) sólo se
 *  serializan cuando la stage matchea. Los cross-endpoint van siempre. */
export type PipelineFilterEndpoint = "triage" | "design" | "feature" | "fix";

/** Convierte filtros al shape `axios params` para el endpoint. Los
 *  específicos por tipo se filtran según `endpoint`. Los rangos van como
 *  ISO-8601 UTC (el BE los interpreta half-open si falta uno). */
export function jobFiltersToServerParams(
  f: PipelineJobFilters,
  endpoint: PipelineFilterEndpoint,
): Record<string, string | number | boolean> {
  const params: Record<string, string | number | boolean> = {};

  // Cross-endpoint
  if (f.service_slug) params.service_slug = f.service_slug;
  if (f.status) params.status = f.status;
  if (f.plan_kind) params.plan_kind = f.plan_kind;
  if (f.plan_ids.length > 0) params.plan_id__in = f.plan_ids.join(",");
  if (f.scope_type) params.scope_type = f.scope_type;
  if (f.scope_id) params.scope_id = f.scope_id;
  // Naming oficial del contrato unificado #1963+#2003 (plan BE #2024,
  // EndpointDoc `GET /fix_jobs` = 2389). El sufijo `_at_` NO va en request;
  // el field del payload sí lo tiene (`requested_at`/`finished_at`).
  if (f.requested_at_since) params.requested_since = f.requested_at_since;
  if (f.requested_at_until) params.requested_until = f.requested_at_until;
  if (f.finished_at_since) params.finished_since = f.finished_at_since;
  if (f.finished_at_until) params.finished_until = f.finished_at_until;
  if (f.author_dev_email) params.author_email = f.author_dev_email;
  if (f.assignee_dev_email) params.assignee_email = f.assignee_dev_email;
  // team_role_slugs acepta CSV. Hoy el FE manda un single, lo pasa igual.
  if (f.assigned_team_role_slug) params.team_role_slugs = f.assigned_team_role_slug;
  if (f.sprint_id) params.sprint_id = f.sprint_id;
  // FR MCP #2003 — filtros del plan asociado. `plan_status`/`plan_priority`
  // llevan prefijo por colisión con el `status`/`priority` propios del job.
  if (f.plan_status) params.plan_status = f.plan_status;
  if (f.plan_priority) params.plan_priority = f.plan_priority;
  if (f.mine_only) params.mine_only = true;
  if (f.only_top_level) params.only_top_level = true;
  if (f.parent_plan_id) params.parent_plan_id = f.parent_plan_id;
  if (f.include_subplans) params.include_subplans = true;
  if (f.created_since) params.created_since = f.created_since;
  if (f.created_until) params.created_until = f.created_until;
  if (f.deadline_since) params.deadline_since = f.deadline_since;
  if (f.deadline_until) params.deadline_until = f.deadline_until;
  if (f.awaiting_human) params.awaiting_human = true;
  if (f.pending_action) params.pending_action = f.pending_action;
  if (f.last_error.length > 0) params.last_error = f.last_error.join(",");

  // Específicos por endpoint
  if (endpoint === "fix" && f.outcome) params.outcome = f.outcome;
  if (endpoint === "triage" && f.classification.length > 0) {
    params.classification = f.classification.join(",");
  }
  if (endpoint === "feature" && f.awaiting_kind) {
    params.awaiting_kind = f.awaiting_kind;
  }

  return params;
}

/** Fingerprint estable para queryKey de TanStack Query. Excluye el
 *  `service_slug`/`status` (que suelen ir separados) — sólo estabiliza el
 *  resto. Los arrays van sorted, así el orden de tags no fragmenta caches. */
export function jobFiltersFingerprint(f: PipelineJobFilters): string {
  return JSON.stringify({
    p: [...f.plan_ids].sort((a, b) => a - b),
    st: f.scope_type,
    si: f.scope_id,
    rs: f.requested_at_since,
    ru: f.requested_at_until,
    fs: f.finished_at_since,
    fu: f.finished_at_until,
    ae: f.author_dev_email,
    ax: f.assignee_dev_email,
    t: f.assigned_team_role_slug,
    sp: f.sprint_id,
    ps: f.plan_status,
    pp: f.plan_priority,
    mo: f.mine_only,
    otl: f.only_top_level,
    pp2: f.parent_plan_id,
    is: f.include_subplans,
    cs: f.created_since,
    cu: f.created_until,
    ds: f.deadline_since,
    du: f.deadline_until,
    ah: f.awaiting_human,
    pa: f.pending_action,
    le: [...f.last_error].sort(),
    o: f.outcome,
    c: [...f.classification].sort(),
    a: f.awaiting_kind,
  });
}

/** Traduce el estado del `PlansFilters` (barra compartida con Plans/Bugs/FRs)
 *  al subset de `PipelineJobFilters` que aplica a los endpoints de jobs
 *  (FR MCP #2003).
 *
 *  Los campos que no aplican (view, id, kinds multi, q, slug) se ignoran —
 *  el section del pipeline los combina aparte:
 *  - `id` → `plan_ids` (single-element cuando hay bypass por ID).
 *  - `kinds` (multi) → NO se mapea: los endpoints de jobs aceptan un solo
 *    `plan_kind` (los consumers actuales usan `planKindFilter` hardcoded).
 *  - `q` (título, client-side en Plans) → no viaja al server.
 *
 *  `scope_id` sin `scope_type` se filtra (el BE exige el par). */
export function plansToJobFilters(
  p: PlansFilters,
): Partial<PipelineJobFilters> {
  const patch: Partial<PipelineJobFilters> = {};
  // Filtros sobre el plan que ya viven en PipelineJobFilters con el mismo
  // nombre semántico:
  if (p.scope_type) {
    patch.scope_type = p.scope_type;
    if (p.scope_id) patch.scope_id = p.scope_id;
  }
  if (p.assignee_email) patch.assignee_dev_email = p.assignee_email;
  if (p.created_by_email) patch.author_dev_email = p.created_by_email;
  if (p.team_role_slug) patch.assigned_team_role_slug = p.team_role_slug;
  if (p.sprint_id) patch.sprint_id = p.sprint_id;
  // Filtros nuevos (FR MCP #2003):
  if (p.status) patch.plan_status = p.status;
  if (p.priority) patch.plan_priority = p.priority;
  if (p.mine_only) patch.mine_only = true;
  if (p.only_top_level) patch.only_top_level = true;
  if (p.parent_plan_id) patch.parent_plan_id = p.parent_plan_id;
  if (p.include_subplans) patch.include_subplans = true;
  if (p.created_since) patch.created_since = p.created_since;
  if (p.created_until) patch.created_until = p.created_until;
  if (p.deadline_since) patch.deadline_since = p.deadline_since;
  if (p.deadline_until) patch.deadline_until = p.deadline_until;
  if (p.awaiting_human) patch.awaiting_human = true;
  if (p.pending_action) patch.pending_action = p.pending_action;
  return patch;
}

/** Aplica `PlansFilters` sobre un `PipelineJobFilters` como master
 *  autoritativo: los campos shared se sobreescriben con el estado de plans
 *  (incluidos los clears — un shared que quedó vacío en plans queda vacío
 *  en jobs). Los campos exclusivos del pipeline (service_slug, status del
 *  job, plan_kind, plan_ids, last_error, outcome, classification,
 *  awaiting_kind, rangos requested/finished_at) se preservan.
 *
 *  Sirve para el bridge unidireccional `PlansFilters compact` → `job_*` en
 *  `FeatureRequestsPipelineTab`: cada patch/reset sobre la barra shared se refleja en la
 *  URL del pipeline. El popover local del pipeline puede seguir tocando los
 *  mismos campos; el último write gana. */
export function applyPlansToJobFilters(
  job: PipelineJobFilters,
  plans: PlansFilters,
): PipelineJobFilters {
  return {
    ...job,
    scope_type: plans.scope_type,
    scope_id: plans.scope_type ? plans.scope_id : "",
    assignee_dev_email: plans.assignee_email,
    author_dev_email: plans.created_by_email,
    assigned_team_role_slug: plans.team_role_slug,
    sprint_id: plans.sprint_id,
    plan_status: plans.status,
    plan_priority: plans.priority,
    mine_only: plans.mine_only,
    only_top_level: plans.only_top_level,
    parent_plan_id: plans.parent_plan_id,
    include_subplans: plans.include_subplans,
    created_since: plans.created_since,
    created_until: plans.created_until,
    deadline_since: plans.deadline_since,
    deadline_until: plans.deadline_until,
    awaiting_human: plans.awaiting_human,
    pending_action: plans.pending_action,
  };
}
