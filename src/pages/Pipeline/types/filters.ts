import type {
  FeatureJobAwaitingKind,
  FixJobOutcome,
  PlanKind,
  PlanPendingKind,
  PlanPriority,
  PlanStatus,
  ScopeType,
  TriageClassification,
} from "../../../api/types";

/** Matriz de filtros server-side de los 4 list endpoints de jobs del
 *  pipeline (`triage_jobs` / `design_jobs` / `feature_jobs` / `fix_jobs`).
 *  Integra el FR MCP #1963 — todos los campos son opcionales y aplicables
 *  cuando la dimensión existe en el endpoint. Los específicos por tipo
 *  (`outcome`, `classification`, `awaiting_kind`) sólo se envían al endpoint
 *  correspondiente. */
export interface PipelineJobFilters {
  /** Cross-endpoint. Restringe por backend. */
  service_slug: string;
  /** Cross-endpoint. Enum distinto por stage — el consumer valida el enum. */
  status: string;
  /** Cross-endpoint. Restringe al kind del plan asociado (FR MCP #1865). */
  plan_kind?: PlanKind;
  /** Cross-endpoint. Comma-list de IDs de plan (cap ~50 en BE). Tiene
   *  precedencia sobre el `plan_id` singular. */
  plan_ids: number[];
  /** Cross-endpoint. Aplica sobre `Plan.scope_type` — NO sobre
   *  `service_slug` del job. Combinado AND con service_slug. */
  scope_type: ScopeType | "";
  /** Cross-endpoint. Requiere `scope_type` no vacío para ser efectivo. */
  scope_id: string;
  /** Cross-endpoint. ISO-8601 UTC. Inclusivo. Half-open si sólo since. */
  requested_at_since: string;
  requested_at_until: string;
  /** Cross-endpoint. Idem. */
  finished_at_since: string;
  finished_at_until: string;
  /** Cross-endpoint. Email del `Plan.author`. Especial: `"unassigned"` NO
   *  aplica (los planes siempre tienen author). */
  author_dev_email: string;
  /** Cross-endpoint. Email del `Plan.assignee`. Valor especial
   *  `"unassigned"` → planes sin asignar. */
  assignee_dev_email: string;
  /** Cross-endpoint. Sobre `Plan.assigned_team_role_slug`. */
  assigned_team_role_slug: string;
  /** Cross-endpoint. Sobre `Plan.sprint_id`. Valor especial `"no_sprint"`
   *  → planes fuera de sprint. Guardamos como string para permitir el valor
   *  especial + evitar cast a number en cada patch. */
  sprint_id: string;
  /** Cross-endpoint (FR MCP #2003). Sobre `Plan.status`. Prefijo `plan_`
   *  para no colisionar con `status` del job. */
  plan_status: PlanStatus | "";
  /** Cross-endpoint (FR MCP #2003). Sobre `Plan.priority`. */
  plan_priority: PlanPriority | "";
  /** Cross-endpoint (FR MCP #2003). Solo planes del caller (author o assignee). */
  mine_only: boolean;
  /** Cross-endpoint (FR MCP #2003). Excluye sub-plans (parent_plan_id != null). */
  only_top_level: boolean;
  /** Cross-endpoint (FR MCP #2003). Sobre `Plan.parent_plan_id`. String para
   *  roundtrip URL; "" = sin filtro. */
  parent_plan_id: string;
  /** Cross-endpoint (FR MCP #2003). Recursivo cuando hay parent_plan_id. */
  include_subplans: boolean;
  /** Cross-endpoint (FR MCP #2003). Rango sobre `Plan.created_at`. ISO-8601 UTC. */
  created_since: string;
  created_until: string;
  /** Cross-endpoint (FR MCP #2003). Rango sobre `Plan.deadline_at`. ISO-8601 UTC. */
  deadline_since: string;
  deadline_until: string;
  /** Cross-endpoint (FR MCP #2003). Flag del plan. */
  awaiting_human: boolean;
  /** Cross-endpoint (FR MCP #2003). Categoría UX del paso pendiente. Setear
   *  implica `awaiting_human=true` en el server. */
  pending_action: PlanPendingKind | "";
  /** Cross-endpoint. Comma-list OR (paridad con fix_jobs). Slugs canónicos
   *  del `FIX_JOB_LAST_ERROR_META` u otros arbitrarios. */
  last_error: string[];
  /** Solo `fix_jobs`. */
  outcome: FixJobOutcome | "";
  /** Solo `triage_jobs`. Comma-list OR. */
  classification: TriageClassification[];
  /** Solo `feature_jobs`. */
  awaiting_kind: FeatureJobAwaitingKind | "";
}

export const EMPTY_JOB_FILTERS: PipelineJobFilters = {
  service_slug: "",
  status: "",
  plan_kind: undefined,
  plan_ids: [],
  scope_type: "",
  scope_id: "",
  requested_at_since: "",
  requested_at_until: "",
  finished_at_since: "",
  finished_at_until: "",
  author_dev_email: "",
  assignee_dev_email: "",
  assigned_team_role_slug: "",
  sprint_id: "",
  plan_status: "",
  plan_priority: "",
  mine_only: false,
  only_top_level: false,
  parent_plan_id: "",
  include_subplans: false,
  created_since: "",
  created_until: "",
  deadline_since: "",
  deadline_until: "",
  awaiting_human: false,
  pending_action: "",
  last_error: [],
  outcome: "",
  classification: [],
  awaiting_kind: "",
};

/** True si algún filtro **avanzado** está activo — los que viven en el
 *  popover. Excluye `service_slug` + `status` (que están en la barra
 *  principal) y `plan_kind` (que se hardcodea por página, no lo maneja el
 *  user). Usado para el badge del popover. */
export function countAdvancedActive(f: PipelineJobFilters): number {
  let n = 0;
  if (f.plan_ids.length > 0) n++;
  if (f.scope_type) n++;
  if (f.requested_at_since || f.requested_at_until) n++;
  if (f.finished_at_since || f.finished_at_until) n++;
  if (f.author_dev_email) n++;
  if (f.assignee_dev_email) n++;
  if (f.assigned_team_role_slug) n++;
  if (f.sprint_id) n++;
  if (f.plan_status) n++;
  if (f.plan_priority) n++;
  if (f.mine_only) n++;
  if (f.only_top_level) n++;
  if (f.parent_plan_id) n++;
  if (f.include_subplans) n++;
  if (f.created_since || f.created_until) n++;
  if (f.deadline_since || f.deadline_until) n++;
  if (f.awaiting_human) n++;
  if (f.pending_action) n++;
  if (f.last_error.length > 0) n++;
  if (f.outcome) n++;
  if (f.classification.length > 0) n++;
  if (f.awaiting_kind) n++;
  return n;
}

/** True si hay algún filtro activo — incluye service/status. Para el
 *  botón "Limpiar" de la barra. */
export function hasActiveJobFilters(f: PipelineJobFilters): boolean {
  return (
    !!f.service_slug
    || !!f.status
    || countAdvancedActive(f) > 0
  );
}
