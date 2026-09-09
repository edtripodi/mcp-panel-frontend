// Shapes que devuelve el MCP. Mantener alineados con
// /api/management/* del backend.

/** Estado de la cuenta de host (dev_* en la zona dev .19) gobernada por el
 *  developer-server. Reconcilia async: applied_state lo reporta el agente. */
export interface HostAccount {
  id: number;
  dev_id: number;
  host: string;
  dev_name: string;
  has_key: boolean;
  desired_state: "active" | "blocked";
  applied_state: "absent" | "active" | "active_nokey" | "blocked" | "error";
}

export interface LocalDev {
  id: number;
  name: string;
  email: string;
  is_admin: boolean;
  is_enabled: boolean;
  auth_provider: string;
  sso_subject?: string | null;
  host_account?: HostAccount | null;
}

export interface SSOUser {
  sso_subject: string;
  email: string;
  username: string;
  name: string;
  is_active_in_auth: boolean;
  tipo_usuario: string;
  local_dev: { id: number; is_enabled: boolean; auth_provider: string } | null;
}

export interface SSOUsersPage {
  count: number;
  next: string | null;
  previous: string | null;
  results: SSOUser[];
}

export interface Team {
  slug: string;
  name: string;
  kind: string;
  default_capabilities: string[];
  member_count: number;
  created_at: string;
  updated_at: string;
}

export interface MembershipDev {
  id: number;
  email: string;
  name: string;
}

export interface TeamRoleSlim {
  slug: string;
  kind: string;
  name: string;
}

export interface Membership {
  id: number;
  dev: MembershipDev;
  team_role: TeamRoleSlim;
  scope_type: string;
  scope_id: string;
  created_at: string;
}

/** Enum de scope_types. Hardcoded — son los 4 fijos del modelo de Membership
 *  (service, frontend_project, cross, global). Para friendly names ver
 *  `SCOPE_TYPE_LABELS` en `labels.ts`. */
export const VALID_SCOPE_TYPES = [
  "service", "frontend_project", "cross", "global",
] as const;
export type ScopeType = (typeof VALID_SCOPE_TYPES)[number];

/** @deprecated Usar `useTeamKinds()` de `teamKinds.ts`. Acá sólo queda
 *  como puente mientras TeamsPage no se refactorea (Fase 5). Removido en
 *  Fase 5 del plan_teams_kinds_dinamicos. */
export const VALID_TEAM_KINDS = [
  "backend", "frontend", "qa", "devops", "tech_lead", "product", "other",
] as const;

/** Tipo de equipo (kind). Data-driven: viene de `GET /api/management/team_kinds`.
 *  Usar el hook `useTeamKinds()` (en `teamKinds.ts`) para obtener el listado
 *  vivo. Ya no hay enum hardcoded del lado FE. */
export interface TeamKind {
  slug: string;
  name: string;
  description_md: string | null;
  default_capabilities: string[];
  is_builtin: boolean;
  created_at: string | null;
  updated_at: string | null;
}

/** Lite shape del catálogo de servicios (`GET /api/management/services`). */
export interface ServiceLite {
  slug: string;
  name: string;
  stack: string | null;
  domain: string | null;
}

/** Lite shape del catálogo de frontend projects
 *  (`GET /api/management/frontend_projects`). */
export interface FrontendProjectLite {
  slug: string;
  name: string;
  stack: string | null;
  consumes: string[];
  /** URL crudo del repo git (formato GitLab, `https://…/<user>/<slug>.git`).
   *  Puede venir `null` cuando el catálogo todavía no lo declaró. Usado por
   *  `PlanProgressTab` para linkear commits/branches (FR #1591). */
  repo_path?: string | null;
}

/** Item de la lista de consumers (FE projects que consumen un service).
 *  Shape de `GET /api/management/services/{slug}/consumers`. */
export interface ServiceConsumer {
  slug: string;
  name: string;
  stack: string | null;
}

export interface ServiceConsumersResponse {
  service_slug: string;
  service_name: string;
  total: number;
  consumers: ServiceConsumer[];
}

// ---- TimeWatch ------------------------------------------------------
//
// Endpoints bajo `/api/management/time/*` + `/api/management/metrics/devs/
// {id}/timesheet`. Track 4/5 del MCP (heartbeats opt-in del CLI; el panel
// expone config + transparencia + timesheet).

export type TimeWatchVisibility = "self" | "team" | "org";

export interface TimeWatchScopeOverride {
  scope_type: ScopeType;
  scope_id: string;
  enabled: boolean;
}

export interface TimeWatchConfig {
  dev_id: number;
  /** Master switch — si false, el CLI no appendea heartbeats. */
  enabled: boolean;
  visibility: TimeWatchVisibility;
  idle_threshold_seconds: number;
  daily_cap_seconds: number;
  /** Whitelist de sources. Único valor real hoy: "agent_hook". */
  sources_allowed: string[];
  scope_overrides: TimeWatchScopeOverride[];
  /** ISO-8601 UTC. null = no en pausa. */
  pause_until: string | null;
}

export interface TimeWatchTotals {
  active_seconds: number;
  sessions: number;
  pending_heartbeats: number;
}

export interface TimeWatchSession {
  id: number;
  scope_id: string;
  scope_type?: ScopeType | null;
  total_active_seconds: number;
  related_plan_id: number | null;
  attribution_source: string;
  started_at?: string | null;
  finished_at?: string | null;
}

export interface TimeWatchTodayResponse {
  /** YYYY-MM-DD (UTC, no ARG). */
  day_utc: string;
  totals: TimeWatchTotals;
  sessions: TimeWatchSession[];
}

export interface TimesheetDayEntry {
  /** YYYY-MM-DD (UTC). */
  date: string;
  sessions: number;
  active_seconds: number;
}

export interface TimesheetTotals {
  days_with_sessions: number;
  sessions: number;
  active_seconds: number;
}

export interface TimesheetResponse {
  target: { id: number; email: string };
  /** ISO-8601 week, e.g. "2026-W21". */
  week_iso: string;
  totals: TimesheetTotals;
  by_day: TimesheetDayEntry[];
  source: string;
}

/** Item de respuesta de `GET /api/management/search` (full-text del catálogo
 *  + workflows). El backend no tiene doc — shape espejado del tool
 *  `search_catalog`. Los kinds posibles son los del catálogo
 *  (service_doc / app_doc / view_container_doc / endpoint_doc /
 *  frontend_project_doc / workflow). */
export interface SearchHit {
  kind: string;
  ref: string;
  scope_type: string;
  scope_id: string;
  title: string;
  snippet: string;
  score: number;
  /** Hint legible del tool MCP recomendado para abrir el item ("get_service_doc(...)" etc.) */
  target_url_hint: string;
}

// ---- Plans / Tasks / Bugs / Directives / Feature requests -----------
//
// Endpoints `/api/management/plans*` del servicio mcp.
// Shape verificado contra `mcp__context__list_plans` y `get_plan`.
// Lifecycle (create/close/log_progress) NO está en REST — se hace por
// MCP tools vía `/mcp/mcp` (JSON-RPC, Streamable HTTP transport).
// Excepción: `feature_request` SÍ tiene REST mirror para alta
// (`POST /api/management/feature-requests`, EndpointDoc 2044). Reclasificar
// también es REST (`POST /api/management/plans/{id}/reclassify`,
// EndpointDoc 2045).

export type PlanKind =
  | "directive" | "plan" | "task" | "bug" | "feature_request";
// Status enum completo. La doc del endpoint /plans es stale (lista 6); el
// workflow `auto_fix_bug_pipeline` agrega `ready_review` + `need_human` como
// estados no-terminales en el camino del bot. `done` es el único terminal
// del happy path.
export type PlanStatus =
  | "draft"
  | "triaging"
  | "open"
  | "in_progress"
  | "ready_review"
  | "need_human"
  | "answered"
  | "done"
  | "fixed"
  | "cancelled";
export type PlanPriority = "low" | "med" | "high" | "critical";

export const PLAN_KIND_VALUES: PlanKind[] = [
  "directive", "plan", "task", "bug", "feature_request",
];
// Orden: estados de "vida" (draft→triaging→open→in_progress→ready_review)
// → escalation (need_human) → terminales (answered/done/fixed/cancelled).
export const PLAN_STATUS_VALUES: PlanStatus[] = [
  "draft", "triaging", "open", "in_progress", "ready_review", "need_human",
  "answered", "done", "fixed", "cancelled",
];
export const PLAN_PRIORITY_VALUES: PlanPriority[] = [
  "low", "med", "high", "critical",
];

export interface PlanActor {
  id: number;
  name: string;
  email: string;
  /** True si el caller es ese mismo dev. Útil para resaltar "es mío". */
  is_self: boolean;
}

// ---- Pipeline autofix / feature (progress mcp #5593 + #5595) ---------
//
// Enriquecimiento por-item del listado unificado (`GET /plans`) para
// items de `kind ∈ {feature_request, bug}`. Expone el estado del pipeline
// (triage → design → feature → fix) y, cuando corresponde, el paso humano
// pendiente (`awaiting`) y su categoría UX (`pending_kind`). Los kinds
// plan/task/directive traen `pipeline: null`.

export type PlanPipelineStage = "design" | "feature" | "triage" | "fix";

/** Paso humano concreto del pipeline. `null` si el pipeline corre solo
 *  (running/queued sin bloqueo) o ya terminó. Mapea 1:1 al gate BE del
 *  workflow feature/autofix (answer_design→answer_design, etc.). */
export type PlanPipelineAwaiting =
  | "answer_design" | "approve_design"
  | "answer_feature" | "approve_merge"
  | "merge" | "attention";

/** Categoría UX del paso pendiente. Agrupa los 6 `awaiting` en 3 buckets
 *  para chips-toggle y counts agregados. question=contestar preguntas
 *  del designer/executor; approval=aprobar diseño/merge; attention=
 *  need_human/failed. */
export type PlanPendingKind = "question" | "approval" | "attention";

export interface PlanPipelineState {
  stage: PlanPipelineStage | null;
  job_id: number;
  job_status: string;
  awaiting: PlanPipelineAwaiting | null;
  pending_kind: PlanPendingKind | null;
  updated_at: string;
}

export const PLAN_PENDING_KIND_VALUES: PlanPendingKind[] = [
  "question", "approval", "attention",
];

/** Shape lite — devuelto por `GET /api/management/plans` y como items
 *  de `children` en el get_plan. `priority` puede ser null (verificado en
 *  runtime para plans/bugs sin priority asignada). */
export interface PlanLite {
  id: number;
  kind: PlanKind;
  scope_type: ScopeType;
  scope_id: string;
  title: string;
  status: PlanStatus;
  priority: PlanPriority | null;
  deadline_at: string | null;
  author_dev_id: number;
  /** En listado puede faltar (solo viene en get_plan/detail). */
  author?: PlanActor;
  assigned_dev_id: number | null;
  assignee?: PlanActor | null;
  /** Team role que tiene este plan asignado. Si != null, cualquier miembro
   *  del team puede claim_task. */
  assigned_team_role_slug?: string | null;
  git_branch: string | null;
  parent_plan_id: number | null;
  sprint_id?: number | null;
  created_at: string;
  updated_at: string;
  /** Devuelto por la tool `my_assignments` (no por `/plans`). True si
   *  el deadline ya pasó y status sigue abierto/in_progress. */
  overdue?: boolean;
  /** Devuelto por la tool `my_assignments`. Score numérico derivado de
   *  priority + deadline. La tool ya devuelve la lista ordenada desc. */
  urgency_score?: number;
  /** Estado del pipeline autofix/feature para items de `kind ∈ {bug,
   *  feature_request}`. `null` para plan/task/directive o cuando no hay
   *  pipeline abierto. Aditivo: backends viejos no lo devuelven y el FE
   *  degrada limpio (celda "—"). */
  pipeline?: PlanPipelineState | null;
  /** Resumen textual del body_md, truncado server-side a ≤200 chars con
   *  markdown trivial limpiado (mismo criterio que `formatNoteBodyPreview`).
   *  Consumido por la vista cards de los listados de plans/bugs/FR/directives.
   *  Aditivo (FR MCP #1888): backends viejos no lo devuelven y las cards
   *  ocultan la fila del preview. Null cuando el body_md está vacío. */
  body_preview?: string | null;
}

/** Shape full — devuelto por `GET /api/management/plans/{id}`.
 *  Incluye body markdown y direct children. Eventos se piden aparte
 *  (`/events`) aunque el endpoint de detalle puede incluirlos inline.  */
export interface PlanFull extends PlanLite {
  body_md: string;
  children: PlanLite[];
  /** Respuestas narrativas del team dueño / auto-fixer al reporter.
   *  Aditivo y opcional durante rollout: puede faltar en responses de
   *  backends viejos. El BE ya filtra por permisos: si el caller no es
   *  del team dueño, solo llegan las `public`. */
  progress?: ProgressEntry[];
  // Lineage de reclassify — todos opcionales hasta que el BE entregue el
  // FR #1484 al MCP ("Exponer original_kind y reclassify metadata en GET
  // /plans y /plans/{id}"). Mientras tanto se derivan FE-side desde
  // `GET /plans/{id}/events` (ver `lib/derivePlanReclassify.ts`). Cuando
  // el BE los devuelva, la utility los prefiere automáticamente y el
  // header drop-ea el fetch de events.
  /** PlanKind del evento `created` del audit log. */
  original_kind?: PlanKind;
  /** `original_kind !== kind`. */
  reclassified?: boolean;
  last_reclassify?: {
    at: string;
    from_kind: PlanKind;
    to_kind: PlanKind;
    /** Null cuando reclasificó el triage IA del auto-fixer. */
    actor_dev_id: number | null;
    actor_kind: "human" | "triage_ai";
  } | null;
}

/** Evento del audit log de un plan — `GET /plans/{id}/events`.
 *  Kinds posibles (per ServiceDoc del MCP):
 *  `created`, `viewed`, `assigned`, `started_work`, `claimed`, `derivated`,
 *  `priority_changed`, `deadline_changed`, `comment`, `status_changed`,
 *  `fixed`, `reopened`, `triage_ai`. El `payload_json` es JSON arbitrario
 *  con shape distinto por kind. */
export interface PlanEvent {
  id: number;
  kind: string;
  actor_dev_id: number | null;
  target_dev_id: number | null;
  payload_json: Record<string, unknown> | null;
  created_at: string;
}

/** Entrada narrativa de resolución/respuesta, adjunta al plan.
 *  Llega inline en `PlanFull.progress[]` (no hay endpoint separado).
 *  - `visibility`: `public` la ve el reporter y consumidores downstream;
 *    `internal` es paso-a-paso del team dueño. El BE gatea por permisos.
 *  - `author_dev_id === AUTO_FIXER_DEV_ID` (29) → el auto-fixer bot.
 *  - `git_branch` / `git_head_sha` se llenan cuando el progress documenta
 *    un fix; el repo de origen NO viene todavía en el payload. */
export interface ProgressEntry {
  id: number;
  body_md: string;
  visibility: "public" | "internal";
  author_dev_id: number;
  git_branch: string | null;
  git_head_sha: string | null;
  created_at: string;
}

/** Atribución de commits — `GET /plans/{id}/commits`. NO es un array plano:
 *  viene agrupado por dev (derivado de ProgressEntry.git_head_sha). */
export interface PlanCommitItem {
  sha: string;
  branch: string | null;
  first_seen_at: string;
  last_seen_at: string;
  progress_entries: number;
}

export interface PlanCommitsByDev {
  dev_id: number;
  email: string;
  name: string;
  commits_count: number;
  commits: PlanCommitItem[];
}

export interface PlanCommitsResponse {
  plan_id: number;
  plan_title: string;
  scope_type: ScopeType | string;
  scope_id: string;
  totals: {
    unique_commits: number;
    progress_entries_with_sha: number;
    devs: number;
  };
  by_dev: PlanCommitsByDev[];
  source: string;
}

/** FR #1548 — `GET /api/management/plans/summary_by_scope`.
 *  Counts agregados server-side por `(scope_type, scope_id)`. Reusa los
 *  mismos filtros que `GET /plans` + `kind_in`. `finalized = status ∈
 *  {done, cancelled, fixed}` (definición del BE). */
export interface PlanScopeSummaryRow {
  scope_type: ScopeType | string;
  scope_id: string;
  total: number;
  by_priority: Record<PlanPriority, number>;
  no_priority: number;
  open: number;
  finalized: number;
  /** Cantidad de plans con acción humana pendiente en el pipeline
   *  (equivalente a `?awaiting_human=true` en `/plans`). Opcional:
   *  el BE lo publica desde progress mcp #5595; si un deploy viejo no
   *  lo trae, el FE degrada limpio (no renderiza dots). */
  awaiting_human?: number;
  /** Breakdown de `awaiting_human` por categoría UX. */
  awaiting_by_kind?: Record<PlanPendingKind, number>;
}

export interface PlanScopeSummaryResponse {
  results: PlanScopeSummaryRow[];
  total: number;
}

/** TimeWatch F4 — `GET /metrics/plans/{id}/time`. */
export interface PlanTimeByDev {
  dev_id: number;
  email: string;
  active_seconds: number;
  sessions: number;
}

export interface PlanTimeAggregate {
  plan_id: number;
  totals: {
    sessions: number;
    active_seconds: number;
  };
  by_dev: PlanTimeByDev[];
  by_attribution?: {
    explicit: number;
    by_scope: number;
    by_files: number;
  };
  source?: string;
}

// ---- Fix jobs (auto-fix pipeline) ----------------------------------
//
// Corridas del bot autónomo que arregla bugs sobre backends con
// `auto_fix_enabled=true`. Endpoints REST en `/api/management/fix_jobs`.

export type FixJobStatus =
  | "queued" | "running" | "verifying" | "pushed" | "failed" | "abandoned";

export type FixJobOutcome =
  | "fixed" | "no_fix_needed" | "needs_human" | "merged";

/** Causa de la última falla de la corrida, detectada por el worker. NULL
 *  cuando la corrida no falló o falló por causas no clasificables (código).
 *  El BE lo documenta (EndpointDoc `GET /fix_jobs`, id 2389) como **texto
 *  freeform, NO un enum cerrado**: `need_login_llm` es el único marker con
 *  semántica de máquina; el resto son mensajes libres (`reaped: ...`,
 *  `claim_for_autofix: ...`, etc.). Por eso el FE tipa `string` laxo y
 *  resuelve label/color/tooltip en `api/labels.ts` con fallback genérico. */
export type FixJobLastError = "need_login_llm" | string;

/** Respuesta de `POST /api/management/autofix/plans/{plan_id}/requeue`
 *  (EndpointDoc oficial id 2461). La lógica del BE decide sola dónde
 *  re-encolar:
 *  - `triage_requeued`: triage falló → attempts en 0, plan a `triaging`.
 *  - `fix_requeued`: cualquier otro fallo → plan a `open` + PlanEvent
 *    (reopened) + fix_job nuevo heredando difficulty del anterior. */
export type RequeueAutofixAction = "triage_requeued" | "fix_requeued";

export interface PostRequeueAutofixResponse {
  plan_id?: number;
  action: RequeueAutofixAction;
  /** Solo en `triage_requeued`: id del triage_job re-encolado. */
  triage_job?: number;
  /** Solo en `fix_requeued`: estado del que venía el plan (need_human/open/…). */
  from_status?: string;
  /** Solo en `fix_requeued`: true si el fix_job quedó efectivamente en cola. */
  enqueued?: boolean;
}

export interface FixJobDiffFile {
  path: string;
  /** M=modified, A=added, D=deleted, R=renamed. */
  status: "M" | "A" | "D" | "R" | string;
  added: number;
  removed: number;
  binary: boolean;
}

export interface FixJobDiffStat {
  head_sha?: string;
  base_sha?: string;
  commit_subject?: string;
  files_changed: number;
  total_added: number;
  total_removed: number;
  files: FixJobDiffFile[];
}

export interface FixJob {
  id: number;
  plan_id: number;
  plan_status?: PlanStatus | string;
  outcome: FixJobOutcome | null;
  service_slug: string;
  status: FixJobStatus;
  result_branch: string | null;
  result_commit: string | null;
  /** NULL en outcomes sin commit (need_human/answered) y en corridas
   *  previas a la migración 0033. */
  diff_stat: FixJobDiffStat | null;
  picked_at: string | null;
  finished_at: string | null;
  /** Pipeline completo — sólo presente en el detalle
   *  (`GET /fix_jobs/{job_id}`), no en el listado. `undefined` o `[]` en
   *  corridas previas al tracking de fases. */
  rounds?: FixJobRound[];
  phases?: FixJobPhase[];
  cost_summary?: FixJobCostSummary | null;
  /** Última causa de falla detectada por el worker. NULL cuando la corrida
   *  no falló o cuando falló por causas no clasificables (código). Ver
   *  `FixJobLastError` para el union conocido. */
  last_error?: FixJobLastError | null;
}

export interface FixJobsListResponse {
  fix_jobs: FixJob[];
  count: number;
}

// ---- Pipeline detail (rounds + phases + cost) -----------------------
//
// Sólo presente en `GET /fix_jobs/{job_id}`. Cubre el loop fixer↔panel y
// cada ejecución de agente (triage, fixer×ronda, V1/V2/V3×ronda) con su
// I/O, métricas y costo. La fase `triage` corre ANTES del fix_job y se
// asocia por `plan_id` (`fix_job_id=null`).

export type FixJobPhaseKind =
  | "triage" | "fixer" | "v1" | "v2" | "v3" | string;

export type FixJobPhaseModel = "opus" | "sonnet" | "haiku" | string;

/** Veredictos: `success/fail/no_fix_needed/needs_human` para fixer;
 *  `pass/fail` para V1/V2/V3. Permisivo con strings nuevos. */
export type FixJobPhaseOutcome =
  | "success" | "fail" | "no_fix_needed" | "needs_human"
  | "pass" | "rejected" | string;

export interface FixJobVerdict {
  outcome: FixJobPhaseOutcome;
  reason?: string | null;
}

export interface FixJobRound {
  round_idx: number;
  /** Veredictos del trio V1 (diff) / V2 (E2E) / V3 (seguridad). Cada
   *  uno opcional — puede no haberse ejecutado en una ronda dada. */
  verdicts?: {
    v1?: FixJobVerdict | null;
    v2?: FixJobVerdict | null;
    v3?: FixJobVerdict | null;
  };
}

export interface FixJobPhase {
  id: number;
  phase: FixJobPhaseKind;
  round_idx: number | null;
  model: FixJobPhaseModel | null;
  outcome: FixJobPhaseOutcome | null;
  /** Prompt completo que recibió el agente (~5-12 KB). */
  input_md: string | null;
  /** Output del agente: veredicto + razón. */
  result_md: string | null;
  /** True cuando hay transcript turn-by-turn descargable vía
   *  `/fix_jobs/{job_id}/phases/{phase_id}/transcript`. False en
   *  corridas previas a la config del bucket S3. */
  has_transcript: boolean;
  input_tokens: number | null;
  output_tokens: number | null;
  cache_read_tokens: number | null;
  cache_creation_tokens: number | null;
  num_turns: number | null;
  duration_s: number | null;
  cost_usd: number | null;
  /** `null` para la fase triage (corre ANTES del fix_job). */
  fix_job_id: number | null;
  created_at: string;
}

export interface FixJobCostByPhase {
  cost_usd: number;
  count: number;
}

export interface FixJobCostSummary {
  total_cost_usd: number;
  total_input_tokens: number;
  total_output_tokens: number;
  /** Llave = `FixJobPhaseKind`. */
  by_phase: Record<string, FixJobCostByPhase>;
}

export interface FixJobTranscriptResponse {
  /** Presigned URL S3 — vence en `expires_in_sec` (default 900s = 15 min).
   *  NO cachear: regenerar on-click. */
  url: string;
  expires_in_sec: number;
  phase: FixJobPhaseKind;
  round_idx: number | null;
}

// ---- Feature pipeline: triage → design → feature --------------------
//
// Pipeline de features del auto-fixer (plan 1627, Fases B/C + triage).
// Endpoints REST en `/api/management/{triage_jobs,design_jobs,feature_jobs}`.
// Shapes verificados contra los EndpointDocs del MCP (service `mcp`,
// 2026-07-06) + ViewContainerDocs `mcp::feature_jobs` / `mcp::triage`.
// El `create_feature_request` y `reclassify` viven en la sección Plans
// (ya cableados) — acá sólo las bandejas de jobs + acciones designer/executor.

// -- Triage (clasificador de intención) --
// `bug` → auto-fixer directo · `acceptable_mod` → executor directo ·
// `complex` → ruta designer (Fase B) · `feature`/`split` → variantes.
export type TriageClassification =
  | "bug" | "acceptable_mod" | "feature" | "complex" | "split" | string;

export type TriageJobStatus = "queued" | "running" | "done" | "failed" | string;

/** Item de `GET /api/management/triage_jobs`. */
export interface TriageJob {
  id: number;
  plan_id: number;
  plan_title?: string | null;
  /** Kind del plan que originó el job. Aditivo (FR MCP #1865): permite
   *  discriminar `bug` vs `feature_request` sin bajar al detalle. Backends
   *  viejos no lo devuelven y el chip degrada a hidden. */
  plan_kind?: PlanKind | null;
  /** Estado actual del plan de origen (`open`, `done`, `answered`, …). */
  plan_status?: PlanStatus | string | null;
  service_slug?: string | null;
  status: TriageJobStatus;
  /** Sólo poblada cuando `status='done'`. */
  classification: TriageClassification | null;
  classification_detail?: string | null;
  attempts?: number;
  last_error?: string | null;
  /** ISO-8601 UTC. Cuando la corrida se encoló. */
  requested_at?: string | null;
  /** ISO-8601 UTC. Cuando el worker la tomó (`status→running`). */
  picked_at?: string | null;
  /** ISO-8601 UTC. Cuando terminó (`status→done|failed`). */
  finished_at?: string | null;
  /** Plan completo embebido (FR MCP #1896). Solo poblado por
   *  `GET /triage_jobs/{job_id}` (detalle) — el listado NO lo trae. Aditivo:
   *  `plan_id` int se mantiene. NO incluye `events` (para eso
   *  `/plans/{id}/events`); `children` puede venir vacío. Construido inline
   *  por el BE — NO dispara el side-effect `viewed` ni re-gatea ACL sobre
   *  el plan (la ACL ya se validó por el triage). */
  plan?: PlanFull | null;
}

/** Envelope canónico offset-based (FR #1636, extendido al pipeline el
 *  2026-07-10 vía directiva #1835). Los campos legacy `triage_jobs` +
 *  `count` siguen presentes para no romper consumers viejos
 *  (ej. `PipelineJobsSidebar`, que no pagina). Los listados nuevos leen
 *  `items`/`page`/`total`/... vía `normalizePaged<TriageJob>()`. */
export interface TriageJobsListResponse {
  triage_jobs: TriageJob[];
  count: number;
  items?: TriageJob[];
  page?: number;
  page_size?: number;
  total?: number;
  total_pages?: number;
  has_more?: boolean;
}

// -- Design (Fase B — ping-pong con el designer) --
// `awaiting_answers`=espera respuesta humana · `ready`=listo para el gate PM ·
// `approved`=terminal post-approve (bug MCP #2019 p2 — antes se quedaba en
// `ready` para siempre y habilitaba re-aprobar) ·
// `cancelled`=terminal escrito por `close_plan` cuando cierra un plan con
// design job abierto, o por `ticket_op(cancel_design)` (FR MCP #2041 — antes
// estaba declarado pero ningún camino lo escribía).
export type DesignJobStatus =
  | "queued" | "running" | "awaiting_answers" | "ready" | "approved" | "failed"
  | "cancelled" | string;

/** Flags de permisos calculados server-side con los MISMOS gates que enforcean
 *  las acciones (FR MCP #1949). Presentes SOLO en el detalle (`/design_jobs/{id}`
 *  y en `feature-flow.design_job`), no en la lista. El FE los refleja en vez
 *  de reimplementar la ACL con proxies heurísticos. Aditivo: si el server no
 *  los envía (payload viejo / cache), se comporta como `false` — el server
 *  revalida cada acción igual. */
export interface DesignJobPermissions {
  /** El caller puede POST `/answer`. Gate: staff BE del slug / tech_lead /
   *  admin / grant `answer_design`. Read-only NO alcanza (no es democrático). */
  can_answer: boolean;
  /** El caller puede POST `/approve`. Gate: staff BE del slug / tech_lead /
   *  admin / grant `approve_design`. */
  can_approve: boolean;
}

// -- Pipeline questions (FR MCP #2111) --

/** Tipo semántico de una pregunta del ping-pong. `validator` viene del feedback
 *  de un validator del executor (`validator_key` poblado); `decision` es un
 *  dead-end que requiere una decisión humana (elegir entre opciones); `clarification`
 *  es la fase de designer pidiendo detalles. Permisivo para no romper si el BE
 *  agrega kinds. */
export type PipelineQuestionKind =
  | "validator" | "decision" | "clarification" | string;

/** Ciclo de vida de una pregunta. `skipped` es cuando el humano llamó
 *  `/questions/resume` sin responderla — el worker la re-pregunta en la
 *  próxima ronda (comportamiento actual). */
export type PipelineQuestionStatus = "open" | "answered" | "skipped";

/** Pregunta estructurada del pipeline (FR MCP #2111). Reemplaza el blob
 *  heurísticamente parseado `questions_md`. `prompt_md` es la pregunta real
 *  (lo que va al textarea); `context_md` es la evidencia/feedback previa
 *  (colapsable, gris). `synthetic=true` marca las preguntas auto-generadas por
 *  el server desde un blob LLM sin split fine-grained (compat Fase 1). */
export interface PipelineQuestion {
  id: number;
  round: number;
  kind: PipelineQuestionKind;
  validator_key: string | null;
  prompt_md: string;
  context_md: string | null;
  status: PipelineQuestionStatus;
  answer_md: string | null;
  answered_at: string | null;
  answered_by_dev_id: number | null;
  synthetic: boolean;
}

/** Respuesta de `POST /{feature|design}_jobs/{id}/questions/{qid}/answer`.
 *  NO dispara el resume del worker: el job sigue `awaiting_answers` hasta que
 *  el humano llame `/questions/resume` explícito. `all_answered` habilita el
 *  botón de retomar. */
export interface PostQuestionAnswerResponse {
  question: PipelineQuestion;
  all_answered: boolean;
  job_status: string;
}

/** Respuesta de `POST /{feature|design}_jobs/{id}/questions/resume`. Retoma la
 *  sesión claude con las respuestas actuales. Preguntas `open` se saltean y se
 *  re-preguntan en la próxima ronda. Errores conocidos: `no_answered_questions`
 *  (no respondiste nada), `not_awaiting_answers` (el job ya cambió de estado). */
export interface PostQuestionResumeResponse {
  resumed: boolean;
  job_status: string;
  answered_count: number;
  skipped_count: number;
}

/** Item de `GET /api/management/design_jobs`. En el detalle
 *  (`/design_jobs/{id}`) además vienen `questions_md` / `design_md`. */
export interface DesignJob {
  id: number;
  plan_id: number;
  service_slug?: string | null;
  status: DesignJobStatus;
  rounds: number;
  plan_title?: string | null;
  /** Kind del plan que originó el job. Aditivo (FR MCP #1865). */
  plan_kind?: PlanKind | null;
  has_questions: boolean;
  has_design: boolean;
  /** Preguntas estructuradas del ping-pong (sólo detalle, FR MCP #2111). Cuando
   *  viene poblado, es la fuente de verdad — `questions_md` queda como
   *  pretty-print server-side deprecado. */
  questions?: PipelineQuestion[] | null;
  /** DEPRECATED por FR MCP #2111 en favor de `questions[]`. Blob markdown
   *  server-side del pretty-print. Se mantiene para retro-compat de clientes
   *  viejos y como copy-paste del detalle. */
  questions_md?: string | null;
  /** Diseño producido cuando `has_design` (sólo detalle). */
  design_md?: string | null;
  last_error?: string | null;
  /** ISO-8601 UTC. Cuando la corrida se encoló. */
  requested_at?: string | null;
  /** ISO-8601 UTC. Cuando terminó (`status→ready|failed`) o `null` si sigue
   *  en `awaiting_answers` / `running`. */
  finished_at?: string | null;
  /** Permisos del caller para actuar sobre este job (FR MCP #1949). Solo
   *  detalle. */
  permissions?: DesignJobPermissions | null;
}

/** Envelope canónico offset — ver nota en `TriageJobsListResponse`. */
export interface DesignJobsListResponse {
  design_jobs: DesignJob[];
  count: number;
  items?: DesignJob[];
  page?: number;
  page_size?: number;
  total?: number;
  total_pages?: number;
  has_more?: boolean;
}

/** Respuesta de `POST /design_jobs/{id}/answer`. Re-encola y retoma la
 *  sesión claude del design-worker (`--resume`). */
export interface PostDesignAnswerResponse {
  ok: boolean;
  job_id: number;
  status: DesignJobStatus;
  resumed: boolean;
  rounds: number;
}

/** Respuesta de `POST /design_jobs/{id}/approve`. Sin `comment_md` →
 *  `status='approved'` + `feature_job_id` (encola el executor). Con
 *  `comment_md` → re-encola al designer para ajuste (NO aprueba). */
export interface PostDesignApproveResponse {
  ok: boolean;
  job_id: number;
  status: string;
  /** Sólo cuando aprobó de verdad (sin comment_md). */
  feature_job_id?: number | null;
}

// -- Feature (Fase C — executor + verdicts) --
export type FeatureJobStatus =
  | "queued" | "running" | "implementing" | "awaiting_answers" | "verifying"
  | "ready_review" | "awaiting_merge" | "need_human" | "merged" | "failed"
  | "cancelled" | string;

/** Estado de un veredicto del executor. `pass`/`fail`/`review`/… (permisivo). */
export type FeatureVerdict = "pass" | "fail" | "review" | string;

/** Llamada HTTP registrada por un validator del executor cuando reproduce el
 *  bug en vivo. `ok=false` marca la call que evidenció el problema; los
 *  campos son best-effort — el emisor puede omitir tamaños/tiempos. */
export interface FeatureVerdictCall {
  ok: boolean;
  method: string;
  api: string;
  esperado?: string;
  status_code?: number;
  response_ms?: number;
  payload_bytes?: number;
  response_bytes?: number;
  payload_resumen?: string;
  response_extracto?: string;
  nota?: string;
}

/** Entrada de la matriz `blast_radius`: qué símbolo del diff probó el
 *  validator, si el candidato aledaño quedó afectado, y por qué. */
export interface FeatureVerdictBlastEntry {
  probado: boolean;
  afectado: boolean;
  simbolo: string;
  candidato: string;
  justificacion: string;
}

/** Check de convención evaluado por el validator `conventions`: la regla,
 *  si el diff la cumple, y el archivo/línea + detalle del hallazgo. */
export interface FeatureVerdictConventionCheck {
  regla: string;
  cumple: boolean;
  archivo?: string;
  detalle?: string;
}

/** Sample de `docker stats` recolectado por el validator durante la corrida.
 *  Los strings vienen con unidad ("146.4MiB", "0.05%", "1.5kB / 838B") —
 *  `parseStats` normaliza a número + unidad para graficar. */
export interface FeatureVerdictStatsSample {
  t: number;
  container: string;
  mem: string;
  cpu_pct: string;
  net_io: string;
  block_io: string;
}

/** Reporte del validator, narrow tipado. La shape es permisiva: cualquier
 *  campo puede faltar; el consumidor renderiza defensivamente. */
export interface FeatureVerdictReport {
  calls?: FeatureVerdictCall[];
  tests?: string[];
  hallazgos?: string[];
  blast_radius?: FeatureVerdictBlastEntry[];
  conventions?: FeatureVerdictConventionCheck[];
  [k: string]: unknown;
}

/** Telemetría de contenedores durante la corrida del validator. Puede ser
 *  `null` en validators estáticos (diff, conventions). */
export interface FeatureVerdictStats {
  samples: FeatureVerdictStatsSample[];
  interval_sec?: number;
}

/** Entrada del array `verdicts` del feature_job: un veredicto por
 *  validator ejecutado en una ronda. Los `validator_key` del panel
 *  feature son `diff`, `conventions`, `e2e_feature`, `blast_radius` y
 *  `security` (plan 1785). El designer emite `design_fidelity` /
 *  `e2e_design`. `e2e` (sin sufijo) queda de corridas viejas. */
export interface FeatureVerdictEntry {
  round: number;
  validator_key: string;
  state: FeatureVerdict;
  detail?: string | null;
  /** Reporte crudo del validator (structure narrow permisiva). */
  report?: FeatureVerdictReport | null;
  /** Telemetría de contenedores (docker stats) capturada durante la
   *  corrida del validator. `null` en validators estáticos. */
  stats?: FeatureVerdictStats | null;
}

/** Kind de la pregunta pendiente del feature_job cuando `awaiting_answers`.
 *  `executor` = el bot se trabó y necesita decisión humana antes de retomar. */
export type FeatureJobAwaitingKind = "executor" | string;

/** Runtime del worker corriendo cuando el `feature_job` está en fase activa
 *  (FR MCP #1868). Presente solo en el detalle (`GET /feature_jobs/{id}`)
 *  cuando `status ∈ {implementing, pushing, mounting, validating,
 *  global_review, merging}`. Fuera de eso viene null (o ausente). El worker
 *  lo persiste en cada heartbeat (~30s). */
export interface FeatureJobWorker {
  host: string;
  pid: number;
  /** ISO-8601 UTC de cuando el worker tomó el job. */
  started_at: string;
  /** `now - picked_at` computado server-side; no re-calcular client-side
   *  para evitar drift de reloj. */
  elapsed_sec: number;
  /** Path del worktree donde corre el bot. */
  worktree_path: string;
  /** Fase actual del pipeline: `executor` | `verifier` | ... (permisivo). */
  current_step?: string | null;
  /** Últimas N líneas del stream del agente. Array de strings crudas. */
  log_tail?: string[] | null;
  /** ISO-8601 UTC del último heartbeat persistido. Si `now - heartbeat_at`
   *  es grande, el worker puede estar trabado. */
  heartbeat_at?: string | null;
}

/** Flags de permisos calculados server-side con los MISMOS gates que enforcean
 *  las acciones (FR MCP #1949). Presentes SOLO en el detalle (`/feature_jobs/{id}`
 *  y en `feature-flow.feature_job`), no en la lista. El FE los refleja en vez
 *  de reimplementar la ACL con proxies heurísticos. Aditivo: si el server no
 *  los envía (payload viejo / cache), se comporta como `false` — el server
 *  revalida cada acción igual. */
export interface FeatureJobPermissions {
  /** El caller puede POST `/answer`. Gate: staff BE del slug / tech_lead /
   *  admin / grant `answer_design` (mismo grant que design; separado por si a
   *  futuro se independiza). */
  can_answer: boolean;
  /** El caller puede POST `/approve_merge`. Gate: staff BE del slug /
   *  tech_lead / admin / grant `approve_design`. */
  can_approve_merge: boolean;
  /** El caller puede POST `/requeue`. Gate: mismo `_can_answer` que
   *  `can_answer` hoy — separado por si a futuro se independiza. */
  can_requeue: boolean;
}

/** Item de `GET /api/management/feature_jobs`. Los campos "sólo detalle"
 *  aparecen en `/feature_jobs/{id}`. */
export interface FeatureJob {
  id: number;
  plan_id: number;
  service_slug?: string | null;
  status: FeatureJobStatus;
  rounds: number;
  has_questions: boolean;
  plan_title?: string | null;
  /** Kind del plan que originó el job. Aditivo (FR MCP #1865). */
  plan_kind?: PlanKind | null;
  /** Cantidad de vueltas de feedback humano recibidas. */
  feedback_count?: number;
  branch?: string | null;
  /** SHA del commit del intento actual (branch `auto-feature/<plan_id>`). */
  result_commit?: string | null;
  /** DesignJob que originó este feature_job. */
  design_job_id?: number | null;
  /** ISO-8601 UTC. Cuando la corrida se encoló. */
  requested_at?: string | null;
  /** ISO-8601 UTC. Cuando terminó (`merged`/`failed`) o `null` si sigue en
   *  ejecución / esperando respuesta. */
  finished_at?: string | null;
  last_error?: string | null;
  /** Preguntas estructuradas del ping-pong (sólo detalle, FR MCP #2111). Cuando
   *  viene poblado, es la fuente de verdad — `questions_md` queda como
   *  pretty-print server-side deprecado. */
  questions?: PipelineQuestion[] | null;
  /** DEPRECATED por FR MCP #2111 en favor de `questions[]`. Blob markdown
   *  server-side del pretty-print. Se mantiene para retro-compat de clientes
   *  viejos y como copy-paste del detalle. */
  questions_md?: string | null;
  /** Kind de la pregunta pendiente cuando `status='awaiting_answers'`. */
  awaiting_kind?: FeatureJobAwaitingKind | null;
  /** Array de veredictos (uno por validator por ronda). Sólo detalle. */
  verdicts?: FeatureVerdictEntry[] | null;
  /** Runtime del worker corriendo (FR MCP #1868). Solo poblado en el
   *  detalle (`GET /feature_jobs/{id}`) cuando el status es activo. */
  worker?: FeatureJobWorker | null;
  /** Permisos del caller para actuar sobre este job (FR MCP #1949). Solo
   *  detalle. */
  permissions?: FeatureJobPermissions | null;
}

/** Envelope canónico offset — ver nota en `TriageJobsListResponse`. */
export interface FeatureJobsListResponse {
  feature_jobs: FeatureJob[];
  count: number;
  items?: FeatureJob[];
  page?: number;
  page_size?: number;
  total?: number;
  total_pages?: number;
  has_more?: boolean;
}

/** Sub-shape de una etapa en `PipelineSummaryResponse`. `by_status` es un
 *  mapa `status → count` (los status varían por etapa y son permisivos). */
export interface PipelineStageSummary {
  total: number;
  by_status: Record<string, number>;
}

/** Respuesta de `GET /api/management/pipeline/summary?service_slug=&plan_kind=`
 *  (FR MCP #1876). Counts agregados por status de las 3 etapas del pipeline
 *  en 1 request. Alimenta la bucket bar y los tabBadges del `PipelineView`
 *  sin fan-outear a las 3 listas completas con `?limit=200`. */
export interface PipelineSummaryResponse {
  triage: PipelineStageSummary;
  design: PipelineStageSummary;
  feature: PipelineStageSummary;
}

/** Respuesta de `GET /api/management/fix_jobs/summary?service_slug=` (FR
 *  MCP #1876). Counts por status del auto-fixer de bugs para el badge de
 *  `/bugs > Auto-fix`. */
export interface FixJobsSummaryResponse {
  total: number;
  by_status: Record<string, number>;
}

/** Entry de `PlanKindSummaryResponse.results`. Un row por kind del catálogo
 *  (`bug`/`feature_request`/`plan`/`task`/`directive`). */
export interface PlanKindSummaryEntry {
  kind: PlanKind;
  total: number;
  open: number;
  finalized: number;
  awaiting_human: number;
}

/** Respuesta de `GET /api/management/plans/summary_by_kind?awaiting_human=&…`
 *  (FR MCP #1876). Counts de plans agregados por kind — usado por los dots
 *  del sidebar (hay pendiente humano en esta sección). Reemplaza el fan-out
 *  de 4 queries paralelas a `summary_by_scope` por kind. `total` es la
 *  suma cross-kind del filtro aplicado (ej. total awaiting_human). */
export interface PlanKindSummaryResponse {
  results: PlanKindSummaryEntry[];
  total: number;
}

/** Respuesta de `POST /feature_jobs/{id}/answer`. */
export interface PostFeatureAnswerResponse {
  ok: boolean;
  job_id: number;
  status: FeatureJobStatus;
  resumed: boolean;
  rounds: number;
}

/** Respuesta de `POST /feature_jobs/{id}/approve_merge` → mergea a main y
 *  cierra el plan. */
export interface PostFeatureApproveMergeResponse {
  ok: boolean;
  job_id: number;
  status: FeatureJobStatus;
  commit_sha?: string | null;
  plan_status?: PlanStatus | string;
}

/** Respuesta de `POST /feature_jobs/{id}/requeue` → reintenta desde
 *  `origin/main` fresco descartando el intento anterior. */
export interface PostFeatureRequeueResponse {
  ok: boolean;
  job_id: number;
  status: FeatureJobStatus;
  fresh_base?: string;
}

// -- Timelines del pipeline --

/** Evento cross-plan de `GET /api/management/plan_events`. Shape distinto
 *  del `PlanEvent` per-plan (`/plans/{id}/events`): trae `plan_id`/`scope_id`
 *  y `payload` (no `payload_json`). Kinds del pipeline: `feasibility`,
 *  `design_questions`/`design_answered`/`design_ready`, `feature_*`,
 *  `triage_*`. */
export interface PipelinePlanEvent {
  id: number;
  plan_id: number;
  kind: string;
  scope_id?: string | null;
  payload?: Record<string, unknown> | null;
  created_at: string;
}

/** Envelope canónico offset — ver nota en `TriageJobsListResponse`. */
export interface PlanEventsListResponse {
  events: PipelinePlanEvent[];
  count: number;
  items?: PipelinePlanEvent[];
  page?: number;
  page_size?: number;
  total?: number;
  total_pages?: number;
  has_more?: boolean;
}

/** Veredicto de factibilidad (feasibility) que abre el flow de un feature. */
export interface FeatureFlowFeasibility {
  verdict?: TriageClassification | string | null;
  detail?: string | null;
}

/** Timeline ensamblado de UN feature — `GET /plans/{id}/feature-flow`.
 *  Junta feasibility + design job + feature job en orden cronológico.
 *  `feature_job` es `null` hasta que se aprueba el diseño. */
export interface FeatureFlow {
  plan_id: number;
  feasibility?: FeatureFlowFeasibility | null;
  design_job?: DesignJob | null;
  feature_job?: FeatureJob | null;
  events?: PipelinePlanEvent[];
}

// ---- Caller introspection (/me) -------------------------------------

export interface MeResponse {
  dev: {
    id: number;
    name: string;
    email: string;
    is_admin: boolean;
    is_enabled: boolean;
    auth_provider: string;
  };
  is_admin: boolean;
  can_manage: boolean;
  /** Para admin: `["*"]` (sentinel). Para no-admin: filtra grants
   *  `scope_type='global' && scope_id='*'`. */
  global_capabilities: string[];
  memberships_count: number;
}

// ---- Workspace bootstrap (/me/workspace) ----------------------------
//
// Single round-trip que reemplaza 5-7 llamadas: identity + teams + caps
// + services accesibles + sprints activos del caller + count de assignments.
// El back marca `ttl_seconds=300` para invitar a cachear.

export interface WorkspaceTeamMembership {
  team_role_slug: string;
  scope_id: string;
}

export interface WorkspaceServiceAccess {
  slug: string;
  consumers: string[];
}

export interface WorkspaceResponse {
  me: { id: number; is_admin: boolean };
  teams: WorkspaceTeamMembership[];
  /** Mapa "scope_type:scope_id" → lista de capability slugs. */
  effective_capabilities: Record<string, string[]>;
  services: WorkspaceServiceAccess[];
  active_sprints: SprintLite[];
  assignments: { plans_count: number };
  ttl_seconds: number;
}

// ---- Effective capabilities por scope -------------------------------

export interface DevCapability {
  capability: string;
  scope_type: string;
  scope_id: string;
  /** De dónde sale la capability: "team_default" | "grant" | "admin" |
   *  "kind_default" | etc. Puede no venir en respuestas simplificadas. */
  source?: string;
  /** Si esta capability viene de un grant, el id del grant para drill-down. */
  grant_id?: number;
  /** ISO-8601 UTC. Solo si la capability viene de un grant temporal. */
  expires_at?: string | null;
}

// ---- Grants ---------------------------------------------------------

export interface Grant {
  id: number;
  /** Algunos endpoints embeben el dev (`{id, email, name}`), otros solo
   *  exponen el id. Mantenemos ambos opcionales. */
  dev?: PlanActor;
  dev_id?: number;
  capability: string;
  scope_type: string;
  scope_id: string;
  /** ISO-8601 UTC. null = permanente. */
  expires_at: string | null;
  /** Server-side flag: compara `expires_at` vs now UTC. Default false si
   *  `expires_at == null`. */
  is_expired?: boolean;
  created_at: string;
  /** Id del dev que creó el grant. */
  granted_by_dev_id?: number;
  granted_by?: PlanActor;
}

/** Response del POST /grants. El back devuelve el grant + un campo `action`
 *  que indica si fue create o update (idempotente). */
export interface GrantCreateResponse extends Grant {
  action: "created" | "updated";
}

/** Response del DELETE /grants/{id}. */
export interface GrantRevokeResponse {
  revoked: boolean;
  id: number;
  dev_email: string;
  capability: string;
  scope: string;
}

// ---- Metrics --------------------------------------------------------
//
// Workload counters por dev/team y LLM usage. Endpoints
// `/api/management/metrics/*` + `/api/management/llm/usage` +
// `/api/management/devs/{id}/usage`. Reads pre-computadas server-side.

export interface DevMetrics {
  dev: PlanActor;
  /** Plans activos asignados directamente al dev. */
  assigned_now: number;
  /** Subset de assigned_now con status='in_progress'. */
  in_progress: number;
  /** Con deadline pasado y status no-terminal. */
  overdue: number;
  /** Bugs con event 'claimed' sin 'started_work' del mismo dev. */
  claimed_unstarted: number;
  /** Bugs en teams del dev sin claim aún. */
  unread_team: number;
}

export interface TeamMetrics {
  team_role_slug: string;
  team_role_name?: string;
  member_count: number;
  bugs_open: number;
  bugs_in_progress: number;
  bugs_overdue: number;
  /** Promedio en segundos desde `created` event hasta `claimed`/`assigned`.
   *  Null si samples_claim=0. */
  avg_time_to_claim_sec: number | null;
  /** Promedio en segundos desde `claimed`/`assigned` hasta `fixed`. */
  avg_time_to_fix_sec: number | null;
  samples_claim: number;
  samples_fix: number;
}

export interface DevLlmUsageRow {
  dev_id: number;
  email: string;
  name: string;
  /** Gasto acumulado en USD. */
  spend: number;
  /** Cap configurado (USD); null = sin cap. */
  max_budget: number | null;
  /** True si el dev tiene virtual-key en LiteLLM. */
  has_key: boolean;
  /** Período del budget (ej. "30d"). */
  budget_duration?: string;
  /** spend / max_budget * 100, si max_budget != null. */
  spend_pct?: number;
}

export interface LlmUsageGlobal {
  total_spend: number;
  by_dev: DevLlmUsageRow[];
}

// ---- Activity heatmap (feature #1374) -------------------------------
//
// Agregación día-de-semana × hora de ProgressEntry + PlanEvent atribuidos a
// los devs. Endpoint `GET /api/management/reports/activity-heatmap`.
// Bucketización server-side en TZ `America/Argentina/Buenos_Aires`.

/** Una celda no-cero de la matriz. dow 0..6 (0=Lun, 6=Dom); hour 0..23. */
export interface ActivityHeatmapCell {
  dow: number;
  hour: number;
  count: number;
}

/** Mini-heatmap por dev (drill-down opcional cuando el filtro no fija dev). */
export interface ActivityHeatmapDevBreakdown {
  dev_id: number;
  email: string;
  name: string;
  total: number;
  cells: ActivityHeatmapCell[];
}

export type ActivityHeatmapSource = "progress_entry" | "plan_event";

export interface ActivityHeatmap {
  /** Rango eco del request, ISO date. */
  since: string;
  until: string;
  /** IANA zone usada para bucketizar. */
  tz: string;
  sources: ActivityHeatmapSource[];
  total_events: number;
  /** Sparse — celdas con count=0 no se incluyen. */
  cells: ActivityHeatmapCell[];
  marginals: {
    by_dow: { dow: number; count: number }[];
    by_hour: { hour: number; count: number }[];
  };
  /** Top franjas día×hora por count desc. */
  top_buckets: ActivityHeatmapCell[];
  /** Cap-eado server-side (~50). Vacío si filter fijó `dev_email`. */
  by_dev: ActivityHeatmapDevBreakdown[];
}

// ---- Notes ----------------------------------------------------------
//
// Mini-inbox personal por dev. Distinto de Plan: sin scope, sin events,
// sin status complejo (solo open/archived). Endpoints `/api/management/notes`.
// PATCH SOLO acepta `{status: "archived"}` — archive es one-way (sin unarchive).

export type NoteStatus = "open" | "archived";

export const NOTE_STATUS_VALUES: NoteStatus[] = ["open", "archived"];

export interface Note {
  id: number;
  body_md: string;
  priority: PlanPriority | null;
  status: NoteStatus;
  target_dev_id: number;
  /** Expandido cuando el endpoint lo incluye; puede faltar si la query
   *  fue lite. */
  target_dev?: PlanActor;
  author_dev_id: number;
  author_dev?: PlanActor;
  /** ISO-8601 UTC. */
  remind_at: string | null;
  /** True si remind_at < ahora y status=open. Solo viene en self-list
   *  (la query directa para target ≠ caller no lo calcula). */
  is_overdue?: boolean;
  created_at: string;
  archived_at: string | null;
}

// ---- Sprints --------------------------------------------------------
//
// Devuelto por `list_my_sprints` (MCP tool, sin args) y por `list_sprints`.
// `allow_direct_plan_link` indica si los devs pueden linkear plans desde
// el panel sin pasar por el owner del sprint.

export type SprintStatus = "active" | "closed" | "cancelled" | string;

export interface SprintLite {
  id: number;
  slug: string;
  title: string;
  goal_md: string;
  parent_sprint_id: number | null;
  owner_dev_id: number;
  owner: PlanActor;
  owner_team_role_slug: string;
  scope_type: ScopeType | string;
  scope_id: string;
  starts_at: string;
  ends_at: string;
  status: SprintStatus;
  allow_direct_plan_link: boolean;
  closed_reason_md: string | null;
  created_at: string;
  closed_at: string | null;
}

/** Eventos del audit log propio del Sprint
 *  (`GET /api/management/sprints/{slug_or_id}/events`). Schema libre del
 *  `payload_json` per-kind — tratar como info opcional. */
export interface SprintEvent {
  id: number;
  actor: PlanActor | null;
  /** `created` / `closed` / `cancelled` / `updated` / `plan_linked` / etc. */
  kind: string;
  payload_json: unknown | null;
  created_at: string;
}

// ---- Audit log ------------------------------------------------------
//
// Acciones administrativas que NO viven en PlanEvent. Endpoint
// `GET /api/management/audit` (admin / MANAGE_DEVS / MANAGE_TEAMS).
// Paginación offset-based con `?page=` (FR #1636, shape `PagedResponse`);
// el modo cursor legacy sigue soportado por el BE pero el panel usa offset.
// `payload_json` schema libre.

export const AUDIT_ACTION_VALUES = [
  "create_team_role",
  "update_team_role",
  "delete_team_role",
  "add_member",
  "remove_member",
  "bulk_add_members",
  "grant_capability",
  "revoke_grant",
  "claim_task",
] as const;

export type AuditAction = (typeof AUDIT_ACTION_VALUES)[number];

export interface AuditEntry {
  id: number;
  /** Algunos eventos legacy pueden no resolver el actor (dev borrado). */
  actor: PlanActor | null;
  /** Catálogo abierto: tratamos strings desconocidos como válidos. */
  action: AuditAction | string;
  /** Tipo del objeto afectado (membership, team_role, grant, plan, etc.). */
  target_type: string;
  /** ID stringified del objeto afectado. */
  target_id: string;
  /** Per-action; schema NO estable, tratar como info opcional. */
  payload_json: unknown | null;
  created_at: string;
}

// ---- Sandbox: mount + worktrees (mount orchestration v2) ------------
//
// El sandbox de cada backend es un recurso con lease + cola + worktrees.
// Endpoints REST bajo `/api/management/services/{slug}/mount*` +
// `/worktrees*` (ViewContainerDoc `mcp::management_http::mount`,
// documentado por Giuliano 2026-06-28). Consumidores: autofix worker,
// host-agent y el panel (esta integración).

/** Slug legible de la prioridad del lease. */
export type MountPrioritySlug = "low" | "med" | "high" | "critical";

/** Valor numérico enviado al BE. Convención fija:
 *  low=0, med=10, high=20, critical=30. */
export type MountPriorityValue = 0 | 10 | 20 | 30;

export const MOUNT_PRIORITY_VALUES: Record<MountPrioritySlug, MountPriorityValue> = {
  low: 0,
  med: 10,
  high: 20,
  critical: 30,
};

export const MOUNT_PRIORITY_SLUGS: MountPrioritySlug[] = [
  "low", "med", "high", "critical",
];

/** Ítem de la cola de espera. El `response_example` de GET /mount muestra
 *  `queue: []` sin schema — los campos abajo son los que el panel necesita.
 *  Opcionales los que aún no vimos confirmados runtime. */
export interface MountQueueItem {
  position: number;
  priority: MountPriorityValue;
  dev_id: number;
  label?: string;
  requested_at?: string;
}

/** Bloque nested `lease` que devuelve `GET /mount`. Shape verificado runtime
 *  (2026-07-08 contra `authentication`). `held_by_kind` cataloga la fuente
 *  del holder — hoy vemos `free`, `dev`, `autofix`. */
export interface MountLease {
  held: boolean;
  held_by_me: boolean;
  held_by_kind: "free" | "dev" | "autofix" | string;
  held_by_dev_id: number | null;
  held_label: string | null;
  /** ISO-8601 UTC. Cuándo expira el lease. */
  held_until: string | null;
  expires_in_sec: number | null;
  expired: boolean;
}

/** Info del último flip de worktree del sandbox. Aparece cuando el BE ya
 *  registra el evento (backends nuevos). */
export interface MountLastFlip {
  label: string;
  status: "done" | "running" | "failed" | string;
  error: string | null;
  /** ISO-8601 UTC. */
  finished_at: string | null;
}

/** Bloque `git` best-effort por worktree. Emitido por FR #1766 en cada item
 *  de `worktrees[]`. El backend lo lee del host via daemon `git_read` — si el
 *  host no responde el bloque entero llega `null` (nunca campos parciales).
 *  `?git=false` en el query saltea el enrich (hot-path).
 *
 *  Autoría del HEAD (`head_author`, `head_author_email`, `head_at`) sumada por
 *  directive #1839 — permite mostrar "quién tocó este sandbox" sin lease
 *  formal. Es el último committer del worktree, no presencia SSH en vivo. */
export interface MountWorktreeGit {
  /** Ref checked-out (branch/tag/commit-ish, ej. "feat/foo", "main"). null si
   *  el worktree está detached o la ref quedó borrada. */
  ref: string | null;
  /** SHA del HEAD (hex de 40 chars). null si git no lo resuelve. */
  head_sha: string | null;
  /** Prefix de 7 chars del HEAD para render corto. null junto con head_sha. */
  head_short: string | null;
  /** Subject line del commit del HEAD (mensaje sin body). null si no lo lee. */
  head_subject: string | null;
  /** True si `git status --porcelain` reporta cambios sin commitear. */
  dirty: boolean;
  /** Nombre humano del autor del HEAD (git `%an`). null si git no lo resuelve. */
  head_author: string | null;
  /** Email del autor del HEAD (git `%ae`). null si git no lo resuelve. */
  head_author_email: string | null;
  /** ISO-8601 UTC del commit del HEAD (git `%aI`). null si git no lo resuelve. */
  head_at: string | null;
}

/** Item enriquecido de `worktrees[]` en `GET /mount` post-FR #1766. Aditivo
 *  sobre `label/branch/kind/last_mounted_at` que ya existían. `git` es
 *  best-effort — puede llegar null si el host git no responde.
 *
 *  Nota: el shape crudo devuelto por el BE puede ser `string` (backends viejos
 *  que aún no rollearon el enrich) o este objeto (backends actualizados).
 *  Normalizar con `normalizeMountWorktrees()` antes de consumir. */
export interface MountWorktreeItem {
  label: string;
  /** Branch del worktree (redundante con `git.ref` cuando `git != null`, pero
   *  se emite siempre — sirve para catálogo básico sin depender del enrich). */
  branch?: string | null;
  /** Discriminador del worktree. "canonical" = el que corre sandbox y no se
   *  puede borrar. Otros valores del BE tolerados como string abierto. */
  kind?: "canonical" | "lease" | string;
  /** ISO-8601 UTC del último flip que dejó este worktree aplicado. null si
   *  nunca fue aplicado. */
  last_mounted_at?: string | null;
  git: MountWorktreeGit | null;
}

/** Estado del mount de UN service. Response de GET /mount. Shape actual
 *  (2026-07-08): `lease` viene nested y opcionalmente `last_flip` /
 *  `stack_dir` / `link_path`. Los campos `held_by_dev_id` / `expires_in_sec`
 *  al nivel raíz quedan tipados como opcionales para compat con backends
 *  viejos que sólo devuelven el shape flat. Preferí `lease.*` cuando esté. */
export interface MountState {
  service_slug: string;
  /** Label del worktree corriendo. "canonical" cuando no hay lease. Ausente
   *  cuando `initialized === false`. */
  applied_label?: string;
  /** True cuando el sandbox está inicializado en disco. Backends viejos
   *  no lo emiten (asumir true). */
  initialized?: boolean;
  /** Info del último flip de worktree si el BE la registra. */
  last_flip?: MountLastFlip | null;
  /** Path físico del stack en el host. Sólo si el BE lo expone. */
  stack_dir?: string;
  /** Path del symlink `current` que apunta al worktree aplicado. */
  link_path?: string;
  /** Estado del lease. Nuevo shape nested — preferí este cuando esté. */
  lease?: MountLease | null;
  /** DEPRECATED — usar `lease.held_by_dev_id`. Mantenido para compat con
   *  backends viejos. null si nadie tiene el lease. */
  held_by_dev_id?: number | null;
  /** DEPRECATED — usar `lease.expires_in_sec`. */
  expires_in_sec?: number | null;
  queue: MountQueueItem[];
  /** Worktrees del sandbox. Post-FR #1766 el BE emite `MountWorktreeItem[]`
   *  (objetos con `git` enriquecido). Backends que aún no rollearon el enrich
   *  siguen emitiendo `string[]` con solo el label. Normalizar con
   *  `normalizeMountWorktrees()` antes de consumir. */
  worktrees: Array<string | MountWorktreeItem>;
}

/** Normaliza `MountState.worktrees` al shape enriquecido `MountWorktreeItem[]`,
 *  absorbiendo backends que todavía emiten `string[]`. Cuando el item viene
 *  como string, sintetiza `{ label, git: null }` (sin ref ni SHA). */
export function normalizeMountWorktrees(
  mount: MountState | null | undefined,
): MountWorktreeItem[] {
  if (!mount || !Array.isArray(mount.worktrees)) return [];
  return mount.worktrees.map((wt) => {
    if (typeof wt === "string") return { label: wt, git: null };
    return wt;
  });
}

// ---- Sandbox: git enriquecido (FRs #1767/#1768/#1781) ---------------

/** Atribución de un commit a un Plan/FR/Bug/Directive (FR #2163). Server-side
 *  join contra `ProgressEntry.git_head_sha`; en caso de múltiples matches,
 *  el server elige el más antiguo por `created_at`. Null cuando el SHA no
 *  fue registrado en ninguna progress entry. */
export interface MountCommitLinkedPlanRef {
  id: number;
  kind: PlanKind;
  title: string;
}

/** Ítem del log de commits. Shared por `recent_commits` (#1767) y
 *  `worktrees/{label}/git` (#1781). */
export interface MountCommit {
  /** SHA completo del commit (hex de 40 chars). */
  sha: string;
  /** Prefix de 7 chars, listo para render. */
  short: string;
  /** Subject line (mensaje sin body). */
  subject: string;
  author_name: string;
  author_email: string;
  /** ISO-8601 UTC del author date. */
  at: string;
  /** SHAs de los parents (1 en fast-forward, 2+ en merges). */
  parents: string[];
  /** Chip clickeable con el Plan/FR/Bug/Directive que originó este commit.
   *  Solo lo emite `recent_commits` (#1767); `worktrees/{label}/git` (#1781)
   *  no hace el join, así que ahí siempre viene undefined. */
  linked_plan_ref?: MountCommitLinkedPlanRef | null;
  /** `true` si el SHA está en el remoto (`origin`), `false` si sólo existe en
   *  el checkout local. Optional para compat con backends viejos (mount-server
   *  pre-v2 no manda el campo — tratar `undefined` como "desconocido", NO
   *  como bloqueante).
   *
   *  **Asimetría del gating**: `in_remote=false` en la punta de una feature
   *  branch con `ahead>0` es NORMAL (todavía no se pusheó). Sólo es señal
   *  accionable visualmente en `canonical` (donde debería estar siempre en
   *  remoto). PERO para el gate del build alcanza tal cual: si el commit no
   *  está en `origin`, el BE lo rechaza con 400 `ref_not_in_remote` sin
   *  importar en qué worktree apareció. */
  in_remote?: boolean;
}

/** Bloque de paginación de `mount/recent_commits`. Contrato v2 mount-server
 *  (directive #2436). Ausente en backends pre-v2 — el consumer debe tratar
 *  `page === undefined` como "no hay más para paginar". `has_more` es el
 *  driver del botón "Cargar más". `total` = `rev-list --count` de la rama
 *  entera, **no** "cuántos sin pushear". */
export interface MountRecentCommitsPage {
  limit: number;
  offset: number;
  total: number;
  returned: number;
  has_more: boolean;
}

/** Response de `GET /services/{slug}/mount/recent_commits?worktree=&limit=&branch=&offset=`.
 *  Contrato v2 (directive #2436): aditivo sobre #1767 — sin `branch` mantiene el
 *  comportamiento viejo (HEAD del worktree). Default `worktree=canonical`,
 *  `limit=5`, máx 50 (pre-v2 era 20). `branch=` (alias `ref=`) acepta locales
 *  y remotas (`origin/bot-fixed`). `page` sólo lo emite mount-server v2. */
export interface MountRecentCommitsResponse {
  service_slug: string;
  worktree: string;
  /** Branch/tag/commit-ish efectivamente resuelto por el server. Con
   *  `?branch=` pasado, refleja ese ref; sin él, el HEAD del worktree. */
  ref: string | null;
  commits: MountCommit[];
  /** Bloque de paginación (mount-server v2+). Optional para retro-compat. */
  page?: MountRecentCommitsPage;
}

/** Bloque de metadata de UN worktree lado del diff. */
export interface MountDiffSide {
  label: string;
  /** Path físico del worktree en el host (útil para debugging visual).
   *  Desde mount-server v2 el label `canonical` se resuelve a
   *  `<stack_dir>/trees/canonical` (antes: `central/proyecto_<slug>`). El
   *  `ahead`/`behind` del diff se computa contra esa nueva ubicación. */
  path: string;
  head_sha: string | null;
}

/** Response de `GET /services/{slug}/mount/diff?left=&right=` (#1768).
 *  Divergencia entre dos worktrees. Default `left=canonical`, `right` obligatorio. */
export interface MountDiffResponse {
  left: MountDiffSide;
  right: MountDiffSide;
  /** Commits en `right` que no están en `left`. */
  ahead: number;
  /** Commits en `left` que no están en `right`. */
  behind: number;
  files_changed: number;
  additions: number;
  deletions: number;
}

/** HEAD de un worktree: SHA corto (7 chars, listo para render) + flag de
 *  presencia en el remoto. Desde mount-server v2 `head` es este objeto; antes
 *  era `string | null` con el SHA de 40 chars. **Breaking**: el compilador
 *  marca los `data.head.slice(...)` viejos. */
export interface MountWorktreeHead {
  short: string;
  in_remote: boolean;
}

/** Response de `GET /services/{slug}/worktrees/{label}/git?log_limit=`
 *  (#1781). Default log 10, max 50. `ahead`/`behind` son contra el upstream
 *  configurado del branch (no contra `canonical`). */
export interface WorktreeGitStatusResponse {
  service_slug: string;
  worktree: string;
  branch: string | null;
  head: MountWorktreeHead | null;
  dirty: boolean;
  ahead: number;
  behind: number;
  log: MountCommit[];
}

// ---- /branches (contrato v2 mount-server, directive #2436) ----------
//
// `GET /api/management/services/{slug}/branches` — endpoint nuevo. Devuelve,
// en UNA sola llamada, los worktrees del disco (via `git worktree list`) y
// las ramas del repo con metadata rica. Reemplaza el heurístico viejo del
// picker (conflaciónar worktree con branch): las ramas son del REPO, no del
// worktree — `?worktree=` sólo elige desde qué árbol físico se lee (el
// listado es idéntico).

/** Resolución del `?worktree=` param: qué árbol físico leyó git. Como todos
 *  los worktrees comparten refs, el listado de ramas es el mismo — este
 *  bloque es sólo trazabilidad. */
export interface ServiceBranchesResolvedFrom {
  worktree: string;
  /** Path físico del worktree resuelto en el host. */
  path: string;
}

/** Item de `worktrees[]` en `/branches`. Sale de `git worktree list`, NO de
 *  la tabla `MountWorktree` del MCP — por eso puede aparecer el checkout
 *  humano `central/proyecto_<slug>` con `label: null` (el MCP no lo
 *  gobierna) y `known_to_mount: false`. No es error, es esperado. */
export interface ServiceBranchesWorktree {
  path: string;
  /** Branch checked-out en ese worktree. null cuando `detached=true`. */
  branch?: string | null;
  detached: boolean;
  /** True cuando es el worktree principal del repo (no un secundario
   *  creado por `git worktree add`). */
  is_main: boolean;
  /** Label del worktree en la tabla `MountWorktree` del MCP. null cuando
   *  no está registrado (checkout humano fuera del pool del MCP). */
  label: string | null;
  /** SHA de 40 chars del HEAD, sólo cuando `detached=true`. */
  head_sha?: string | null;
  /** True cuando el worktree existe en la tabla `MountWorktree` del MCP. */
  known_to_mount: boolean;
  /** True cuando el `applied_label` del mount apunta a este worktree. */
  is_applied: boolean;
}

/** HEAD de una rama en `/branches`. */
export interface ServiceBranchHead {
  /** SHA corto de 7 chars, listo para render (matchea el formato de
   *  `MountCommit.short` — comparable con `shaKey()`/`shaMatches()`). */
  short: string;
  subject: string;
  author_name: string;
  /** ISO-8601 UTC del author date. */
  at: string;
  /** True cuando el SHA del HEAD está en `origin`. false = commit local-only
   *  (bloqueante para build). Semántica idéntica a `MountCommit.in_remote`. */
  in_remote: boolean;
}

/** Item de `branches[]` en `/branches`. Las ramas son del REPO, no del
 *  worktree — `checked_out_in` dice cuál worktree la tiene checkeada (git
 *  no permite dos worktrees en la misma rama). */
export interface ServiceBranch {
  name: string;
  kind: "local" | "remote";
  /** Cantidad de commits de la rama (`rev-list --count`). Ausente cuando
   *  el caller pasó `counts=false`. */
  commits?: number;
  head: ServiceBranchHead;
  /** Nombre del upstream configurado. null si la rama no lo tiene. */
  upstream: string | null;
  /** Commits ahead/behind del upstream. null cuando no hay upstream. */
  ahead: number | null;
  behind: number | null;
  /** True cuando el upstream se borró del remoto (el ref local sobrevive). */
  upstream_gone: boolean;
  /** True cuando ésta es la rama del worktree resuelto por `?worktree=`
   *  (default `canonical`). */
  is_current: boolean;
  /** Label del worktree que tiene checkeada esta rama. null cuando no
   *  está checked-out en ningún worktree. */
  checked_out_in: string | null;
  /** Path físico del worktree que la tiene checkeada. null cuando
   *  `checked_out_in` es null. */
  checked_out_path: string | null;
}

/** Totales del listado. `truncated=true` cuando el `limit` recortó — el
 *  consumer debería avisar (aviso o permitir subir el limit / desactivar
 *  `include_remote`). */
export interface ServiceBranchesTotals {
  /** Total de ramas locales del repo (sin recortar). */
  local: number;
  /** Total de ramas remotas del repo (sin recortar). */
  remote: number;
  /** Cantidad de items devueltos en `branches[]`. */
  returned: number;
  truncated: boolean;
}

/** Response de `GET /api/management/services/{slug}/branches`. Contrato v2
 *  mount-server (directive #2436). Params: `worktree=` (default
 *  `canonical`), `include_remote=` (default true), `limit=` (default 200,
 *  máx 1000), `counts=false` para saltear el `rev-list --count` por rama
 *  (más rápido con muchas ramas). */
export interface ServiceBranchesResponse {
  resolved_from: ServiceBranchesResolvedFrom;
  applied_label: string | null;
  worktrees: ServiceBranchesWorktree[];
  branches: ServiceBranch[];
  totals: ServiceBranchesTotals;
}

/** Sub-shape enriquecido del bloque `git` del worktree `applied` en
 *  `MountBulkRow.applied_git` (FR MCP #1892). Análogo al `MountWorktreeGit`
 *  del single, con `head_author_email` marcado opcional porque el bulk
 *  actual no lo separa del `head_author` (los consumidores lo usan como
 *  hint de tooltip — undefined queda sin tooltip). */
export interface MountBulkAppliedGit {
  ref: string | null;
  head_sha: string | null;
  head_short: string | null;
  head_subject: string | null;
  head_author: string | null;
  head_author_email?: string | null;
  head_at: string | null;
  dirty: boolean;
}

/** Kind del holder del lease en el `MountBulkRow` (FR MCP #1892). Viaja
 *  SIEMPRE (no requiere `?enrich=git`). Disparador del chip "Necesita
 *  atención" cuando `held_by_kind === "autofix"` + gate humano abierto. */
export type MountBulkHeldByKind =
  | "autofix" | "dev" | "self" | "free" | null;

/** Row magro del endpoint bulk `GET /api/management/services/mounts`.
 *  Reemplaza el fan-out de N `GET /mount` en `/sandbox`. Sin `queue[]` ni
 *  `worktrees[]` completos (para eso, el GET single). */
export interface MountBulkRow {
  service_slug: string;
  /** false → sandbox no inicializado. Cuando false, ignorar el resto. */
  initialized: boolean;
  applied_label: string | null;
  held_by_dev_id: number | null;
  /** Discrimina autofix (bot) / dev (humano) / self / free (sin holder).
   *  Aditivo (FR MCP #1892) — viaja SIEMPRE aunque no se pida `?enrich=git`.
   *  Backends viejos: undefined → tratar como null (free). */
  held_by_kind?: MountBulkHeldByKind;
  expires_in_sec: number | null;
  queue_length: number;
  worktrees_count: number;
  /** Bloque `git` del worktree corriendo (`applied_label`). Aditivo,
   *  requiere `?enrich=git` en el request (FR MCP #1892). Best-effort:
   *  si el host-git no responde o no hay `applied_label`, viene null.
   *  Sin este campo (backends viejos o request sin `?enrich=git`) → el
   *  FE degrada a las columnas vacías. */
  applied_git?: MountBulkAppliedGit | null;
  /** SHA del HEAD del worktree `canonical`. Aditivo, requiere
   *  `?enrich=git` (FR MCP #1892). Se compara con `applied_git.head_sha`
   *  para el chip "≠ canonical". */
  canonical_head_sha?: string | null;
}

/** Response del bulk. Services filtrados por ACL (los no legibles se
 *  saltean sin romper el batch). */
export interface MountsBulkResponse {
  results: MountBulkRow[];
}

/** Body de POST /mount. */
export interface RequestMountBody {
  label: string;
  priority: MountPriorityValue;
  preempt: boolean;
  /** Plan que motiva el mount (trazabilidad). */
  source_plan_id?: number | null;
}

/** Response de POST /mount. Discriminated union por `state`. */
export type RequestMountResponse =
  | { state: "granted"; lease_token: string; expires_in_sec: number }
  | { state: "queued"; position: number };

/** Body compartido de POST /mount/renew y /mount/release. */
export interface LeaseTokenBody {
  lease_token: string;
}

export interface RenewMountResponse {
  expires_in_sec: number;
}

export interface ReleaseMountResponse {
  released: boolean;
  /** Dev que hereda el lease si había cola. null si quedó libre. */
  next_holder_dev_id: number | null;
}

/** Kinds del audit log del mount. Los primeros están confirmados vía runtime
 *  (`GET /mount/history` real de `invoicer`, 2026-07-04); el resto sale del
 *  ViewContainerDoc. Union abierto para tolerar nuevos kinds del BE. */
export type MountEventKind =
  | "granted" | "released" | "renewed" | "preempted" | "claimed"
  | "queued" | "expired"
  | "worktree_created" | "worktree_removed"
  | string;

/** Ítem del timeline `GET /mount/history`. Shape confirmado runtime:
 *  el evento tiene id + kind + dev_id + from_label/to_label + payload + at.
 *  El anterior nombre `label` era una suposición del response_example doc-only
 *  y no coincide con lo que emite el BE. */
export interface MountEvent {
  id: number;
  kind: MountEventKind;
  dev_id: number | null;
  from_label: string | null;
  to_label: string | null;
  /** Extra por-kind. Ej: en `queued` viene `{ priority: 0..30 }`. */
  payload: Record<string, unknown> | null;
  at: string;
}

/** Response de `GET /services/{slug}/mount/history`. Paginación cursor
 *  keyset (FR MCP #1869): `?limit=` (default 50, max 200) + `?cursor=<id>`
 *  para la siguiente página. `next_cursor` es el `id` del último evento
 *  de la página cuando hay más para traer, o `null` en la última página. */
export interface MountHistoryResponse {
  service_slug: string;
  events: MountEvent[];
  /** `id` del último evento cuando hay más para traer; `null` en la
   *  última página. Aditivo (FR MCP #1869) — backends viejos no lo
   *  emiten, el FE degrada a "no more pages" (undefined ≈ null). */
  next_cursor?: number | null;
}

/** Sub-shape de `MountsBulkHistoryResponse.results[]` — timeline de UN
 *  service dentro del bulk cross-sandbox. Mismo shape de evento que el
 *  single (FR MCP #1893). */
export interface MountsBulkHistoryItem {
  service_slug: string;
  events: MountEvent[];
}

/** Response de `GET /api/management/services/mounts/history` (FR MCP
 *  #1893). Timeline bulk de N sandboxes en 1 request. `limit` es POR
 *  service (no total). Services no legibles se saltean silenciosamente. */
export interface MountsBulkHistoryResponse {
  results: MountsBulkHistoryItem[];
}

/** Body de POST /worktrees. */
export interface CreateWorktreeBody {
  ref: string;
  label: string;
}

export type WorktreeOpKind = "create_worktree" | "remove_worktree";
export type OpsJobStatus =
  | "queued" | "running" | "done" | "failed" | string;

/** Response asincrónica de POST /worktrees y DELETE /worktrees/{label}. */
export interface WorktreeOpResponse {
  ops_job_id: number;
  status: OpsJobStatus;
  kind: WorktreeOpKind;
}

/** Kinds del endpoint `POST /services/{slug}/branch_op` (release/steal del
 *  lease + ops adyacentes, FR #1900). Union abierto para tolerar kinds
 *  nuevos que sume el backend sin obligar bump del FE. */
export type BranchOpKind =
  | "release_lease"
  | "steal_lease"
  | string;

/** Body de `POST /services/{slug}/branch_op`. `kind` obligatorio; el resto
 *  varía por operación (ej. `steal_lease` puede llevar `target_dev_id`). */
export interface BranchOpBody {
  kind: BranchOpKind;
  /** Extra por-kind. Ej: `target_dev_id` en `steal_lease`. */
  [k: string]: unknown;
}

/** Row del async job que devuelve `POST /branch_op` + `GET /ops_jobs/{id}`.
 *  Polling típico: cada 1s hasta `status ∈ {done, failed}`, luego invalidate
 *  `[getMountState, slug]`. `result` opcional — algunos kinds no devuelven
 *  payload al cerrar. */
export interface OpsJob {
  id: number;
  kind: string;
  status: OpsJobStatus;
  service_slug?: string | null;
  dev_id?: number | null;
  /** ISO-8601 UTC. */
  created_at: string;
  /** ISO-8601 UTC. Null mientras corre. */
  finished_at?: string | null;
  error?: string | null;
  result?: Record<string, unknown> | null;
}

/** Label reservado del worktree que corre el sandbox (no se puede borrar). */
export const CANONICAL_WORKTREE_LABEL = "canonical";

// ---- Sandbox: detalle de commit por SHA (endpoint /mount/commits/{sha}) ----

/** Origen de la atribución de un commit a un Plan (server-side, orden de
 *  confiabilidad decreciente):
 *   - `feature_job`: `feature_job.result_commit` (pipeline SIEMPRE deja el
 *     merge acá; el más confiable).
 *   - `plan_event_fixed`: `PlanEvent(kind='fixed').payload_json.commit_sha`
 *     (declarado por humano al cerrar un bug con `set_fixed`; opcional).
 *   - `progress_entry`: `ProgressEntry.git_head_sha` (cierre manual vía
 *     `close_plan`/`log_progress`).
 *   - `fix_job`: `fix_job.result_commit` (el bot en su branch `bot-fixed` —
 *     el MENOS confiable, no siempre matchea main).
 *   - `null`: commit fuera del pipeline (push manual). NO es error. */
export type MountCommitAttributionSource =
  | "feature_job"
  | "plan_event_fixed"
  | "progress_entry"
  | "fix_job"
  | null;

/** Dev embebido en la atribución (approved_by / closed_by). El servidor lo
 *  resuelve al devolver el detalle; nunca es un id pelado. */
export interface MountCommitAttributionDev {
  id: number;
  name: string;
  email: string;
}

/** Plan al que fue atribuido el commit. Más rico que `MountCommitLinkedPlanRef`
 *  porque incluye status y scope — el join va contra las 4 fuentes en orden. */
export interface MountCommitAttributionPlan {
  id: number;
  kind: PlanKind;
  title: string;
  status: string;
  scope_type: string;
  scope_id: string;
}

/** Bloque `attribution` de la respuesta. `source=null` significa commit
 *  huérfano (push manual / hotfix). `approved_by` puede ser `null` cuando fue
 *  auto-merge; `closed_by` es el actor que emitió el evento `feature_merged`
 *  / `fixed` / `progress`. */
export interface MountCommitAttribution {
  source: MountCommitAttributionSource;
  /** Presente si `source === "feature_job"`. */
  feature_job_id?: number | null;
  /** Presente si `source === "fix_job"`. */
  fix_job_id?: number | null;
  plan: MountCommitAttributionPlan | null;
  approved_by: MountCommitAttributionDev | null;
  closed_by: MountCommitAttributionDev | null;
  /** ISO-8601 UTC del evento que fija la attribution (merge / fixed / progress). */
  event_at: string | null;
}

/** Response de `GET /services/{slug}/mount/commits/{sha}` — detalle rico de
 *  UN commit por SHA (hex 7-40). El shape del `commit` es el mismo que
 *  `MountCommit` (subject/autor/at/parents), y el `attribution` cruza contra
 *  4 fuentes server-side para responder "¿qué plan/bug/FR originó este
 *  commit y quién lo aprobó/cerró?". Requiere el daemon `git_read` del host
 *  (502/503 si no responde — sin fallback en este endpoint). */
export interface MountCommitDetailResponse {
  service_slug: string;
  worktree: string;
  commit: MountCommit;
  attribution: MountCommitAttribution;
}

// ---- Registry tokens (fe_registry_push) -----------------------------
//
// Credenciales long-lived del docker login contra `registry.local`.
// Endpoints REST bajo `/api/management/registry/token[/{id}]` (workflow
// `fe_registry_push`). El token plano SOLO viene en la respuesta del POST;
// los GET listan metadata sin el secreto.

/** Item que devuelve `GET /api/management/registry/token` (shape verificado
 *  runtime: `{items: RegistryToken[]}`). Sin doc formal en el catálogo —
 *  inferido del container doc (`registry_auth.py`: mint/list/revoke sobre la
 *  tabla `registry_token`). */
export interface RegistryToken {
  id: number;
  label: string | null;
  revoked: boolean;
  /** ISO-8601 UTC. */
  created_at: string;
  /** ISO-8601 UTC. Null si el token nunca se usó. */
  last_used_at: string | null;
}

/** Response de `POST /api/management/registry/token`. El `token` plano se
 *  devuelve UNA sola vez (ver workflow doc + gotchas del endpoint 2580). */
export interface RegistryTokenMintResponse {
  /** Secreto plano — sólo en esta respuesta. Guardar y usar como password
   *  del `docker login`. */
  token: string;
  label: string | null;
  /** Línea copy-paste sugerida por el BE. */
  usage?: string;
  /** Id del row nuevo, si el BE lo emite (necesario para poder revocarlo
   *  después). Opcional porque hoy la doc del endpoint no lo lista. */
  id?: number;
}

// ---- Host tokens (plan #3428 — self-service credenciales de máquina) --
//
// Credencial por dev por host emitida por el MCP. Reemplaza al login por
// sesión de Claude Code: cada dev genera un token acá, lo pega una vez con
// `mcp_login --token <T>` y esa máquina queda conectada 180 días — Claude
// Code + hooks del host usan el mismo credencial (contrato #3429). Cap
// configurable por env (default 5) por dev, TTL 180d, revocable de a uno.
// Endpoints REST bajo `/api/management/host_tokens[/{id}]`, autenticados
// con el JWT del SSO del panel — NO existe `target_dev_id`: cada dev
// administra sólo los suyos.

/** Item que devuelve `GET /api/management/host_tokens`. `expired: true` NO
 *  significa revocado: sigue en la lista para que el dev entienda qué pasó
 *  con esa máquina, y **no ocupa cupo** contra el `max_per_dev`. */
export interface HostToken {
  id: number;
  name: string;
  /** ISO-8601 UTC. */
  created_at: string;
  /** ISO-8601 UTC. `created_at + expires_in_days` server-side. */
  expires_at: string;
  /** ISO-8601 UTC. Null si el token nunca se usó. */
  last_used_at: string | null;
  /** Ya venció (now > expires_at). Sigue visible pero NO ocupa cupo. */
  expired: boolean;
}

/** Response de `GET /api/management/host_tokens`. Los tres límites vienen
 *  en el payload porque son configurables por env server-side; el FE NO
 *  debe hardcodear `max_per_dev=5` ni `default_ttl_days=180`. */
export interface HostTokensListResponse {
  tokens: HostToken[];
  max_per_dev: number;
  default_ttl_days: number;
  max_ttl_days: number;
}

/** Body de `POST /api/management/host_tokens`. `name` es lo único con lo
 *  que el dev va a reconocer al token en la lista, así que es obligatorio
 *  (400 `name_required` con `hint` si viene vacío o sólo espacios).
 *  `expires_in_days` es opcional; el server lo recorta a `max_ttl_days`
 *  sin avisar, así que el FE capa el input al leer el GET. */
export interface HostTokenMintRequest {
  name: string;
  expires_in_days?: number;
}

/** Response del `POST`. El plano `token` sólo viaja acá — no se persiste
 *  server-side y no vuelve en el GET. Si el dev cierra el modal sin
 *  copiarlo hay que emitir otro. */
export interface HostTokenMintResponse {
  token: string;
  meta: {
    id: number;
    name: string;
    /** ISO-8601 UTC. */
    expires_at: string;
  };
}

/** Payload del 409 `too_many_tokens` cuando el dev intenta emitir uno
 *  arriba del cap. `live` es la lista actual de tokens vivos (mismo shape
 *  del GET) y `suggestion` es el candidato natural a revocar (el que hace
 *  más que no se usa). El FE lo parsea con un guard local en
 *  `MintHostTokenModal.tsx` porque `extractApiError` colapsa el payload en
 *  `message + hint` y se pierde la sugerencia estructurada. */
export interface TooManyTokensPayload {
  error: "too_many_tokens";
  live: HostToken[];
  suggestion: { id: number; name: string };
}

// ---- Registry: downloads (pull path, TTL 900s) ----------------------
//
// Camino de pull para imágenes descargables (dev tools tipo `rpimaker`).
// Distinto del push (`fe_registry_push`): el token es efímero, one-shot,
// no se lista y no se revoca — vive únicamente el tiempo del countdown
// del cliente. Endpoints (aún no documentados en el catálogo MCP al
// 2026-08-25):
//   GET  /api/management/registry/downloads               → catálogo público
//   POST /api/management/registry/downloads/{clave}/token → mint efímero
//
// Auditable server-side como `registry.download_token`.

/** Item del catálogo devuelto por `GET /api/management/registry/downloads`.
 *  Sin secretos — se puede pedir al montar la pantalla. `notas` opcional
 *  (bullets extras para el user). */
export interface RegistryDownloadItem {
  clave: string;
  nombre: string;
  imagen: string;
  repo: string;
  tag: string;
  descripcion: string;
  notas?: string[];
}

/** Response completa del catálogo. `ttl_segundos` es el TTL declarado del
 *  token minteado (informativo — el countdown real se deriva de
 *  `expires_at` del mint). */
export interface RegistryDownloadsCatalogResponse {
  items: RegistryDownloadItem[];
  ttl_segundos: number;
}

/** Un paso pre-armado por el BE en la respuesta del mint. El único con
 *  `sensible: true` es el `docker login` — el frontend lo enmascara por
 *  default y sólo lo revela on-demand. `titulo` es opcional; si falta,
 *  el consumer lo deriva del `comando`. */
export interface RegistryDownloadStep {
  titulo?: string;
  comando: string;
  sensible: boolean;
}

/** Response de `POST /api/management/registry/downloads/{clave}/token`.
 *  El `token` plano viaja UNA sola vez (ya viene embebido en el `pasos[]`
 *  del login). `expires_at` = ISO-8601 UTC; TTL server-side = 900s. */
export interface RegistryDownloadTokenResponse {
  token: string;
  expires_at: string;
  pasos: RegistryDownloadStep[];
}

// ---- Registry: repos (Fase 2 del epic 1823) -------------------------
//
// Listado de imágenes FE del registry (`registry.local`) agrupadas
// por FrontendProject, filtradas por `read_full`. Fuente del selector de tags
// en `/deployments` (Fase 3 lee este listado para elegir qué promover a prod).
// Endpoint doc: `GET /api/management/registry/repos` (id 2621).

/** Autor del push de una imagen. Puede ser null si la imagen se pusheó antes
 *  de la captura de atribución (Fase 1) o fuera del authz — junto con `digest`.
 *  `username` viene del SSOUser vinculado al pusher; null si el pusher no está
 *  en SSO (FR #2205). */
export interface RegistryImagePushedBy {
  id: number;
  name: string;
  email: string;
  username: string | null;
}

/** Imagen individual (tag) dentro de un repo. Los tags salen en vivo del
 *  registry v2 — imágenes pre-atribución llegan con `tracked=false` y
 *  `pushed_at`/`pushed_by`/`digest` nulos (no había captura de metadata). */
export interface RegistryImage {
  tag: string;
  digest: string | null;
  size_bytes: number;
  media_type: string;
  /** ISO-8601 UTC. Null en imágenes pre-atribución (`tracked=false`). */
  pushed_at: string | null;
  pushed_by: RegistryImagePushedBy | null;
  tracked: boolean;
}

/** Repo (ej. `fe_boxito_web`) con sus tags. Un mismo FP puede tener múltiples
 *  repos que compartan prefijo (ej. `fe_boxito_smoketest` como artefacto). */
export interface RegistryRepo {
  repo: string;
  images: RegistryImage[];
}

/** Row agrupado por FP en el response de `/registry/repos`. `name` es el
 *  display name del FP (no el slug). */
export interface RegistryReposItem {
  fp_slug: string;
  name: string;
  repos: RegistryRepo[];
}

/** Response de `GET /api/management/registry/repos`. Si el registry no
 *  responde, `registry_reachable=false` y `items[].repos[].images` cae al
 *  cache local `registry_image` (parcial). */
export interface RegistryReposResponse {
  items: RegistryReposItem[];
  registry_reachable: boolean;
}

// ---- Prod Registry (Fase 3 — directiva #2081) -----------------------
//
// Promoción de imágenes FE del registry sandbox al host de producción
// (10.66.66.1). El MCP orquesta al mount-server remoto: dispara pull+swap,
// registra la request local (`prod_mount_request`) y refleja el estado
// del mount remoto vía polling / webhook `/api/deploy/events`.
//
// Endpoints REST bajo `/api/management/registry/prod-*`. Shapes verificados
// E2E contra sandbox 2026-07-20:
// - GET  /registry/prod-status              → ProdStatusResponse
// - POST /registry/prod-mount               → PromoteProdMountResponse
// - GET  /registry/prod-mount/{remote_mount_id} → ProdMountDetail
//
// Gate: capability `promote_prod` scoped a `frontend_project:<slug>`
// (separada de `read_full` y del mount de sandbox — grant explícito por FP).

/** Status agregado de un mount remoto (host 10.66.66.1). Es el TOP-LEVEL
 *  en `ProdMountDetail.mount.status` y también en `ProdRemote.last_mount.status`.
 *  Truth del mount actual — preferir sobre `Promotion.status` (que refleja
 *  el estado de la ORDEN local, no del mount remoto). */
export type RemoteMountStatus = "pending" | "running" | "success" | "failed";

/** Status individual de UN step (`docker pull`/`docker rm -f`/`docker run`). */
export type MountStepStatus = "pending" | "running" | "success" | "failed";

/** Nombres literales de los 3 steps del mount remoto, en orden `seq=1,2,3`. */
export type MountStepName = "docker pull" | "docker rm -f (old)" | "docker run (new)";

/** Status de la ORDEN de promoción (row local `prod_mount_request`). Refleja
 *  si el POST llegó al server remoto o no — NO refleja si el mount terminó.
 *  Para el estado del mount real usar `RemoteMountStatus` de `remote.last_mount`
 *  o de `ProdMountDetail.mount`. */
export type PromotionStatus = "requested" | "success" | "failed" | "request_failed";

/** Requester de un mount remoto — el mount-server devuelve el email como string
 *  plano, NO como object dev. Distinto de `PromotionRequestedBy`. */
export type RemoteMountRequestedBy = string;

/** Requester de una orden local de promoción — el MCP expande al dev completo. */
export interface PromotionRequestedBy {
  id: number;
  name: string;
  email: string;
}

/** Row del mount-server remoto (host 10.66.66.1). MISMA shape se emite en
 *  `ProdRemote.last_mount` y en `ProdMountDetail.mount`. */
export interface RemoteMount {
  /** Id LOCAL del mount en el server remoto. Distinto del id local del
   *  `prod_mount_request` que devuelve `PromoteProdMountResponse.id`. */
  id: number;
  fp_slug: string;
  image_repo: string;
  tag: string;
  image_ref: string;
  container_name: string;
  host_port: number;
  /** ⚠ STRING, no bool. El mount-server serializa el flag como texto. */
  sbx: "true" | "false";
  status: RemoteMountStatus;
  requested_by: RemoteMountRequestedBy;
  source_ip: string;
  /** ISO-8601 UTC. */
  started_at: string;
  /** ISO-8601 UTC. Null mientras corre. */
  finished_at: string | null;
  error_message: string | null;
  /** ISO-8601 UTC. */
  created_at: string;
}

/** Un step del mount remoto (`docker pull`/`docker rm -f`/`docker run`). */
export interface MountStep {
  id: number;
  mount_id: number;
  /** 1, 2, 3 — orden de ejecución. */
  seq: number;
  name: MountStepName;
  /** Comando completo con args. Útil para tooltip / expandible. */
  command: string;
  status: MountStepStatus;
  /** Exit code del comando. null si aún no terminó. */
  exit_code: number | null;
  /** ISO-8601 UTC. */
  started_at: string | null;
  /** ISO-8601 UTC. */
  finished_at: string | null;
  /** ⚠ Path del HOST remoto, NO leíble por el FE. Solo referencia. */
  stdout_path: string;
  /** ⚠ Path del HOST remoto, NO leíble por el FE. Solo referencia. */
  stderr_path: string;
  stdout_bytes: number;
  /** > 0 = hubo salida en stderr — indicador visual (chip warning). */
  stderr_bytes: number;
}

/** Estado en vivo del mount corriendo en prod, según el mount-server remoto.
 *  null en toda `ProdStatusItem` si `remote_reachable=false` en el response. */
export interface ProdRemote {
  fp_slug: string;
  image_repo: string;
  container_name: string;
  host_port: number;
  domain: string;
  /** Container existe en el host remoto (puede estar detenido). */
  exists: boolean;
  /** Container corriendo AHORA. `exists && !running` = detenido. */
  running: boolean;
  current_image: string;
  current_tag: string;
  /** ISO-8601 UTC. */
  started_at: string;
  health: string | null;
  last_mount: RemoteMount;
}

/** Row local de una orden de promoción (`prod_mount_request`). Mismo shape
 *  para `promotions.last` y `promotions.history[]`. También es el body de
 *  `PromoteProdMountResponse` (sin `remote`). */
export interface Promotion {
  /** Id LOCAL del row `prod_mount_request`. NO confundir con `remote_mount_id`. */
  id: number;
  fp_slug: string;
  repo: string;
  tag: string;
  status: PromotionStatus;
  /** Poblado cuando `status='request_failed'` (401/403/404/400/unreachable). */
  detail: string | null;
  /** Id del mount en el server remoto — usar para `GET /prod-mount/{id}`. */
  remote_mount_id: number | null;
  /** null = confirmado solo por reconciliación perezosa; no-null = confirmado
   *  por webhook `/api/deploy/events`. Indicador visual "en vivo vs. inferido". */
  last_event_id: string | null;
  requested_by: PromotionRequestedBy;
  /** ISO-8601 UTC. */
  created_at: string;
}

/** Historial de promociones de UN FP. `last` es un shortcut al primer item
 *  de `history` (por conveniencia — evita `history[0]` en el consumer). */
export interface ProdPromotions {
  fp_slug: string;
  last: Promotion | null;
  history: Promotion[];
}

/** Row del listado agregado por FP en `ProdStatusResponse.items`. */
export interface ProdStatusItem {
  fp_slug: string;
  /** null si `remote_reachable=false` en el response. */
  remote: ProdRemote | null;
  promotions: ProdPromotions;
}

/** Response de `GET /api/management/registry/prod-status`. */
export interface ProdStatusResponse {
  items: ProdStatusItem[];
  /** false = el host de prod (10.66.66.1) no respondió. Los `items[].remote`
   *  quedan null; el historial local (`promotions`) igual se devuelve. */
  remote_reachable: boolean;
  remote_error: string | null;
}

/** Body de `POST /api/management/registry/prod-mount`. `repo` debe salir
 *  de `ProdRemote.image_repo` — no derivar `<fp>_web`. */
export interface PromoteProdMountBody {
  repo: string;
  tag: string;
}

/** Response de `POST /api/management/registry/prod-mount`. 202 con `status`
 *  `requested` en happy path; `request_failed` con `detail` si el remoto
 *  rechazó. `remote` presente solo si el POST llegó al remoto. */
export interface PromoteProdMountResponse extends Promotion {
  remote?: {
    accepted: boolean;
    mount_id: number;
  };
}

/** Response de `GET /api/management/registry/prod-mount/{remote_mount_id}`. */
export interface ProdMountDetail {
  mount: RemoteMount;
  steps: MountStep[];
}

// ---- Mi actividad reciente (feed cross-scope) -----------------------
//
// Endpoint `GET /api/management/me/activity` (directiva #1837 → BE #1795).
// Merge cronológico DESC de `progress_entry` (author=self) + `plan_event`
// (actor=self) del caller, cross-scope. Self-only: la autorización es
// "author/actor == caller", no se re-filtra por scope. Paginación offset
// (`page`/`page_size`) con envelope canónico + `next_cursor` (=`created_at`
// del último item cuando `has_more`) para infinite scroll opcional.

export const ME_ACTIVITY_KIND_VALUES = ["progress", "plan_event"] as const;
export type MeActivityKind = (typeof ME_ACTIVITY_KIND_VALUES)[number];

/** Fila `kind='progress'`: un `progress_entry` que el caller creó como
 *  autor. Reusa el shape de `ProgressEntry` (visibility/git_*) + el scope
 *  y título del plan al que pertenece. Body sin trimear (el card lo
 *  colapsa client-side). */
export interface MeActivityProgressItem {
  kind: "progress";
  id: number;
  plan_id: number;
  plan_title: string;
  scope_type: string;
  scope_id: string;
  body_md: string;
  visibility: "public" | "internal";
  git_branch: string | null;
  git_head_sha: string | null;
  created_at: string;
}

/** Fila `kind='plan_event'`: una entrada del audit log donde el caller es
 *  el actor. `event_kind` matchea los slugs de `PLAN_EVENT_KIND_LABELS`
 *  (assigned, started_work, status_changed, etc). `payload_json` es
 *  arbitrario por kind — el card renderiza un resumen best-effort. */
export interface MeActivityPlanEventItem {
  kind: "plan_event";
  id: number;
  plan_id: number;
  plan_title: string;
  scope_type: string;
  scope_id: string;
  event_kind: string;
  payload_json: Record<string, unknown> | null;
  created_at: string;
}

export type MeActivityItem =
  | MeActivityProgressItem
  | MeActivityPlanEventItem;

/** Envelope de `GET /api/management/me/activity`. Combina el envelope
 *  canónico de paginación offset (`items/page/page_size/total/total_pages/
 *  has_more`) con extras: `count` (== total, alias legacy) y `next_cursor`
 *  (== `created_at` del último ítem cuando `has_more`, null en la última
 *  página). El cursor deja la puerta abierta a paginar por `?since=` si
 *  la lista crece; hoy avanzamos por `page`. */
export interface MeActivityListResponse {
  items: MeActivityItem[];
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
  has_more: boolean;
  count: number;
  next_cursor: string | null;
}

// ---- Ideas ----------------------------------------------------------
//
// Pileta de descubrimiento del MCP (epic backend #1902, live 2026-07-12).
// Endpoints REST bajo `/api/management/ideas*` (EndpointDocs 2650-2655,
// ViewContainer `ideas` id 415). Gates: `create_idea` (intake, self por
// default) + `manage_ideas` (triage: promote/discard/duplicate).
//
// Lifecycle:
//   raw → triaging → promoted | discarded | duplicate
//
// Promote genera un GRUPO de N feature_requests (FE+BE) con grafo de
// dependencias — las FE con `depends_on: [índices service]` nacen
// `status='blocked'` y el server las libera al cerrar el BE upstream
// (release secuenciado).

export type IdeaStatus =
  | "raw" | "triaging" | "promoted" | "discarded" | "duplicate";

export const IDEA_STATUS_VALUES: IdeaStatus[] = [
  "raw", "triaging", "promoted", "discarded", "duplicate",
];

/** Shape lite — devuelto por `GET /api/management/ideas` (listado). El BE
 *  documenta el minimum garantizado; `demand`, `pain_today`, timestamps y
 *  otros vienen best-effort — los declaramos opcionales para no rompernos
 *  si el contrato se afina. */
export interface IdeaLite {
  id: number;
  fe_project_slug: string;
  title: string;
  status: IdeaStatus;
  priority: PlanPriority | null;
  client_ref: string | null;
  demand: string | null;
  owner_team_role_slug: string | null;
  submitted_by_dev_id: number;
  /** Autor enriquecido si el BE lo expone. Fallback: renderizar dev_id crudo. */
  submitted_by?: PlanActor | null;
  /** Campos del intake — el BE los devuelve como parte del modelo Idea.
   *  Opcionales acá porque el listado lite puede no expandirlos. */
  what?: string | null;
  who_and_goal?: string | null;
  pain_today?: string | null;
  example?: string | null;
  commercial_urgency?: string | null;
  screen_hint?: string | null;
  created_at?: string;
  updated_at?: string;
}

/** Kind de evento en el audit log de una idea. Set no cerrado (el BE puede
 *  emitir más kinds); string permisivo para renderizar unknown como fallback. */
export type IdeaEventKind =
  | "created" | "status_changed" | "promoted" | "discarded"
  | "marked_duplicate" | string;

/** Fila del audit log de la idea. `payload_json` varía por kind y se
 *  renderiza con `<FriendlyPayloadTable>` cuando no matchea un shape conocido. */
export interface IdeaEvent {
  id?: number;
  kind: IdeaEventKind;
  actor_dev_id?: number | null;
  actor?: PlanActor | null;
  payload_json?: Record<string, unknown> | null;
  created_at?: string;
}

/** Feature promovida — cada una es (o será) un plan MCP. Poblado en el detail
 *  cuando `status='promoted'`. La forma que devuelve el BE es
 *  `{id, scope_type, scope_id, status}` como mínimo; el resto es defensivo. */
export interface IdeaFeature {
  /** Plan_id del feature generado. */
  id: number;
  scope_type: ScopeType;
  scope_id: string;
  title?: string;
  status?: PlanStatus;
  /** Sólo poblado cuando el promote incluyó criterios; el detail puede
   *  no traerlos si el plan ya evolucionó. */
  acceptance_criteria?: string[] | null;
  /** IDs de otros IdeaFeature del mismo grupo — poblado cuando el server
   *  materializa el grafo del release secuenciado. */
  depends_on?: number[] | null;
}

/** Shape full — devuelto por `GET /api/management/ideas/{id}`. */
export interface IdeaFull extends IdeaLite {
  /** ID de la idea canónica cuando `status='duplicate'`. */
  duplicate_of_id?: number | null;
  events: IdeaEvent[];
  /** Poblado solo cuando `status='promoted'`. */
  features: IdeaFeature[];
}

/** Respuesta de `GET /api/management/ideas/summary_by_status` (FR MCP #1936).
 *  Counts agregados en 1 request para alimentar el strip de chips clickeables
 *  del módulo /ideas — reemplaza el fan-out de 5 queries
 *  `?status=<x>&page_size=1`. El BE NO acepta `status` como filter (cuenta
 *  todos); sí acepta `fe_project_slug` y `owner_team_role_slug` opcionales
 *  para reflejar el contexto de filtros del listado. Visibilidad = misma que
 *  `list_ideas` (admin/`manage_ideas` cuentan TODAS; el resto solo las que
 *  cargó). */
export interface IdeasSummaryByStatus {
  raw: number;
  triaging: number;
  promoted: number;
  discarded: number;
  duplicate: number;
  total: number;
}

/** Body de `POST /api/management/ideas`. `fe_project_slug`, `title`, `what`,
 *  `who_and_goal` son requeridos por el BE; al menos uno de `client_ref` |
 *  `demand` debe venir (400 `missing_provenance` si no). */
export interface IdeaCreatePayload {
  fe_project_slug: string;
  title: string;
  what: string;
  who_and_goal: string;
  client_ref?: string;
  demand?: string;
  pain_today?: string;
  example?: string;
  commercial_urgency?: string;
  screen_hint?: string;
  priority?: PlanPriority;
}

/** Una feature del batch de `POST /api/management/ideas/{id}/promote`.
 *  `depends_on` = índices posicionales 0-based de otras features `service`
 *  del mismo array. Feature FE con hermanos BE REQUIERE `depends_on` (≥1)
 *  o `no_depende_de_be=true`. */
export interface PromoteFeaturePayload {
  scope_type: ScopeType;
  scope_id: string;
  title: string;
  problem_value: string;
  acceptance_criteria: string[];
  depends_on?: number[];
  no_depende_de_be?: boolean;
}

/** Body de `POST /api/management/ideas/{id}/promote`. */
export interface IdeaPromotePayload {
  features: PromoteFeaturePayload[];
}

/** Body de `PATCH /api/management/ideas/{id}` (FR MCP #2152). Patch parcial:
 *  solo los campos incluidos se modifican. Gate: autor o `manage_ideas` sobre
 *  el `fe_project_slug` de la idea. Solo aceptado si `status ∈ {raw, triaging}`
 *  — editar una idea `promoted`/`discarded`/`duplicate` devuelve 409. No
 *  permite cambiar `fe_project_slug` ni `status` (los cambios de estado siguen
 *  siendo exclusivos de `promote`/`discard`/`mark_duplicate`). */
export interface IdeaUpdatePayload {
  title?: string;
  what?: string;
  who_and_goal?: string;
  pain_today?: string;
  example?: string;
  commercial_urgency?: string;
  screen_hint?: string;
  client_ref?: string;
  demand?: string;
  priority?: PlanPriority;
}

/** Body de `POST /api/management/ideas/{id}/discard`. `reason` requerido. */
export interface IdeaDiscardPayload {
  reason: string;
}

/** Body de `POST /api/management/ideas/{id}/duplicate`. `duplicate_of_id` !=
 *  idea_id; 404 si el canónico no existe. */
export interface IdeaDuplicatePayload {
  duplicate_of_id: number;
}

// ---- Build+push a registry (directives #2083 + #2085) ----------------

/** Estado del pedido de build+push orquestado por `mcp` (`management` app).
 *  `partial_failure` = algunos componentes pushearon y otros no (estado real,
 *  hay que distinguirlo de `success` y de `failed`). */
export type BuildStatus =
  | "pending"
  | "running"
  | "success"
  | "partial_failure"
  | "failed";

/** Resultado por componente del build (gunicorn, daphne, celery_worker, …
 *  varía por backend; sale del `docker-compose.build.yml` del repo).
 *  `pruned` (aditivo post-#2085): tags LOCALES que el worker borró del host
 *  tras el push exitoso. El registry conserva historial — es housekeeping
 *  del disco local. */
export interface BuildComponentResult {
  service: string;
  status: "pushed" | "failed" | "skipped";
  tag?: string;
  error?: string;
  pruned?: string[];
}

/** Resultado consolidado de un BuildRequest. Ausente hasta que el job progrese
 *  suficientemente (durante `pending` puede no existir). */
export interface BuildResult {
  /** Formato `YYYY-MM-DDtHHMM`, se usa para promover al host de producción. */
  version: string;
  sha: string;
  components: BuildComponentResult[];
  /** FR #2165 — SHA del commit source de la imagen (label OCI `built_from_sha`).
   *  Aditivo: backends viejos no lo emiten, el FE degrada silent (columna
   *  Origen vacía en el Registry layer). */
  built_from_sha?: string | null;
  /** FR #2165 — ref (branch/tag) source de la imagen. Info-only. */
  built_from_ref?: string | null;
}

/** Dev que disparó el build, embebido por el BE. Mismo shape que
 *  `BeDeployRequestedBy` del lado deploys — se declara aparte para no acoplar
 *  dos endpoints distintos que pueden evolucionar por separado. */
export interface BuildRequestedBy {
  id: number;
  name: string;
  email: string;
}

/** Un pedido de build+push. Response de `GET /services/{slug}/build/{id}` y
 *  también embebido en `BuildsListItem.last`/`history`. `detail` puede traer
 *  info humana sobre el estado (ej. motivo de fallo).
 *
 *  Shape alineado con el server (bug #2125): el BE emite `requested_by` como
 *  **objeto embebido**, no `requested_by_dev_id` — mientras el FE declaraba el
 *  id, la columna "Dev" de todas las tablas de builds mostraba `—`. */
export interface BuildRequest {
  id: number;
  service_slug: string;
  git_ref: string;
  status: BuildStatus;
  detail: string | null;
  result?: BuildResult | null;
  /** Opcional: los builds encolados por un bot pueden no tener dev. */
  requested_by?: BuildRequestedBy | null;
  created_at: string;
  /** Cuándo el worker tomó el job. Con `created_at` da el tiempo en cola;
   *  con `now` da el cronómetro del build corriendo. */
  picked_at?: string | null;
  /** Cuándo terminó (success o failed). Con `picked_at` da la duración. */
  finished_at?: string | null;
}

/** Item de `GET /services/builds` (cross-backend). `last` (nombre del BE,
 *  no `latest`) es el último request registrado o `null` si nunca se
 *  buildeó ese service. */
export interface BuildsListItem {
  service_slug: string;
  last: BuildRequest | null;
  history: BuildRequest[];
}

/** Response de `GET /api/management/services/builds`. Wrapper `{items, count}`
 *  con paginación magra (todo lo accesible en un shot; `count === items.length`). */
export interface ListServiceBuildsResponse {
  items: BuildsListItem[];
  count: number;
}

/** Body de `POST /services/{slug}/build`. `git_ref` opcional (default
 *  `"latest"` server-side). */
export interface PostServiceBuildBody {
  git_ref?: string;
}

/** Response de `POST /services/{slug}/build` — 202 Accepted. */
export interface PostServiceBuildResponse {
  id: number;
  status: "pending";
}

// ---- BE Deploys a producción (directive #2091) ----------------------
//
// Endpoints bajo `/api/management/services/{slug}/deploy` + `/services/deploys`.
// Análogos a Prod/FE mount, pero para backends: el MCP orquesta al mount-server
// de 10.66.66.1 vía POST /promote_be. Gate: capability `promote_prod` scoped
// a `service:<slug>` (NO scoped a FP como Prod/FE). El status transiciona
// principalmente por webhook `/api/deploy/events`; reconciliación perezosa
// on-read como fallback.

export type BeDeployStatus =
  | "requested"
  | "running"
  | "success"
  | "failed"
  | "request_failed"
  | "cancelled";

export interface BeDeployRequestedBy {
  id: number;
  name: string;
  email: string;
}

/** Info de la aceptación del pedido por el mount-server de `.1`. */
export interface BeDeployRemote {
  accepted: boolean;
  reason: string | null;
  deploy_id: number | null;
}

/** Kind de la orden que registró la fila local. Sprint 128 (plan #2528)
 *  distingue accionadores del mismo shape:
 *   - `deploy` — promote/latest: `compose pull` + `up -d`.
 *   - `migrate` — aplica pendientes sin redeploy.
 *   - `restart` — `compose restart`.
 *   - `rolling` — deploy sin downtime (el hook `.1` lo usa como `recreate`
 *     value del bloque `remote.last_deploy` para deploys reales; la fila
 *     local del MCP lo mapea a `deploy` en `promotions.last.recreate`,
 *     pero el bloque remoto conserva `rolling`). */
export type RecreateKind = "deploy" | "migrate" | "restart" | "rolling";

/** Resumen del bloque de migraciones que emite el webhook al terminar un
 *  deploy/migrate. `ran: false` = la sonda no corrió (auto_migrate off);
 *  `applied_apps: []` = corrió y no había nada pendiente. */
export interface DeployMigrationsBlock {
  ran: boolean;
  ok: boolean;
  applied_apps: string[];
}

/** Row local de `be_deploy_request`. Mismo shape para `deploys.last`,
 *  `deploys.history[]` en `ListBeDeploysResponse`, y `PostBeDeployResponse`
 *  (que la extiende con `remote`). `last_event_id` no-null = confirmado
 *  por webhook; null = status desde reconciliación perezosa.
 *
 *  Sprint 128: se agregaron `recreate` (obligatorio, describe la orden) y
 *  `migrations` (resumen del bloque post-webhook, opcional). Ambos vienen
 *  también en las filas viejas — el hook las emitió con `recreate:"deploy"`
 *  y `migrations:null` durante la migración. */
export interface BeDeployRequest {
  id: number;
  service_slug: string;
  project: string;
  version: string;
  status: BeDeployStatus;
  remote_deploy_id: number | null;
  last_event_id: string | null;
  detail?: string | null;
  requested_by: BeDeployRequestedBy;
  created_at: string;
  recreate?: RecreateKind;
  migrations?: DeployMigrationsBlock | null;
}

export interface BeDeploysListItem {
  service_slug: string;
  last: BeDeployRequest | null;
  history: BeDeployRequest[];
}

/** Response de `GET /api/management/services/deploys`. */
export interface ListBeDeploysResponse {
  items: BeDeploysListItem[];
}

/** Body de `POST /api/management/services/{slug}/deploy`. */
export interface PostBeDeployBody {
  version: string;
}

/** Response de `POST /api/management/services/{slug}/deploy`. */
export interface PostBeDeployResponse extends BeDeployRequest {
  remote: BeDeployRemote;
}

/** Un step del deploy remoto (`compose pull`, `compose up`, `prune`). */
export interface BeDeployStep {
  name: string;
  status: string;
  exit_code: number | null;
  started_at: string | null;
  finished_at: string | null;
  output?: string | null;
}

/** Response de `GET /api/management/services/{slug}/deploy/{remote_deploy_id}`.
 *  Pasa directo al agente de `.1` y devuelve status + steps del compose. */
export interface GetBeDeployDetail {
  deploy: BeDeployRequest;
  steps: BeDeployStep[];
}

// ---- Registry mount manual (rollback sandbox FE) ---------------------

/** Body de `POST /api/management/registry/mount`. Encola un mount MANUAL
 *  de la imagen `repo:tag` como contenedor `<fp_slug>` en el sandbox
 *  (`trigger='manual'`). Sirve para volver a una versión anterior — la
 *  última se auto-montea al pushear (`trigger='push'`, sin este endpoint). */
export interface PostRegistryMountBody {
  repo: string;
  tag: string;
}

export type RegistryMountStatus =
  | "pending"
  | "ignored_same_digest"
  | "running"
  | "success"
  | "failed";

/** Response de `POST /api/management/registry/mount`. Idempotente por
 *  image-id (si ya corre esa imagen → `ignored_same_digest`). */
export interface PostRegistryMountResponse {
  request_id: number;
  fp_slug: string;
  repo: string;
  tag: string;
  status: RegistryMountStatus;
  trigger: "manual" | "push";
}

/** Status terminal del row `fe_mount_request` (source of truth de "qué
 *  imagen corre AHORA en el contenedor del FP en sandbox"). Distinto del
 *  transient `RegistryMountStatus` que devuelve el POST — `mounted` es el
 *  status del row después de que el fe-mount-worker cerró el swap. */
export type FeMountRequestStatus =
  | "pending"
  | "running"
  | "mounted"
  | "ignored_same_digest"
  | "failed";

/** Un row de `fe_mount_request`. Autor + trazabilidad del swap: quién pidió
 *  qué, cuándo el worker lo agarró y cuándo terminó (o falló). El `tag` acá
 *  es el REAL corriendo en el contenedor, NO derivado del push más reciente. */
export interface FeMountRequestRow {
  id: number;
  fp_slug: string;
  repo: string;
  tag: string;
  digest: string | null;
  status: FeMountRequestStatus;
  trigger: "manual" | "push";
  detail: string | null;
  result: unknown;
  requested_by: { id: number; name: string; email: string };
  created_at: string;
  picked_at: string | null;
  finished_at: string | null;
}

/** Un FP dentro del response de `GET /api/management/registry/mounts`. */
export interface RegistryMountsItem {
  fp_slug: string;
  /** Último row con `status='mounted'` — lo que corre AHORA. Null si nunca
   *  se completó un mount para este FP (o el worker no procesó ninguno). */
  current_mounted: FeMountRequestRow | null;
  /** Últimos pedidos (desc), inclusive los `pending`/`running`/`failed`. */
  history: FeMountRequestRow[];
}

/** Response de `GET /api/management/registry/mounts`. Estado + historial de
 *  montajes por FrontendProject accesible (`read_full`). Usamos
 *  `current_mounted.tag` como la SOURCE OF TRUTH del tag corriendo en sbx —
 *  el heurístico de "último `pushed_at`" del registry NO alcanza porque un
 *  mount manual (rollback) desacopla "más reciente pusheada" de "montada". */
export interface RegistryMountsResponse {
  items: RegistryMountsItem[];
  count: number;
}

// ---- Logs de runtime (consola `/logs`, plan #2231) ------------------
//
// Pipeline: Vector lee los logs de Docker de los stacks Django + los FE, los
// publica en Redis pub/sub (live tail, `GET /ws`) y los persiste en Postgres
// (histórico, `GET /api/management/logs`, retención 14 días). Contratos
// canónicos en los EndpointDocs de `service:mcp`.

/** Entorno de una fuente de logs. Excluyente: una fuente es de sandbox o de
 *  prod, nunca de las dos. El env viaja en el TOPIC del WS, no sólo en el
 *  payload. */
export type LogEnv = "sandbox" | "prod";

/** Valor del filtro `env` del histórico. `all` es el opt-in explícito a
 *  mezclar entornos — sin él el server asume `sandbox`. */
export type LogEnvFilter = LogEnv | "all";

/** Niveles conocidos, en orden de severidad creciente. DEBUG llega sólo por
 *  el WS: se filtra en Vector antes de persistir (~1.2 GB/día de ruido). */
export const LOG_LEVEL_VALUES = [
  "DEBUG",
  "INFO",
  "WARNING",
  "ERROR",
  "CRITICAL",
] as const;

export type LogLevel = (typeof LOG_LEVEL_VALUES)[number];

/** `kind` derivado del catálogo cruzando el slug contra `service` y
 *  `frontend_project`. `unknown` = Vector mira un container que no
 *  corresponde a ningún proyecto (vale avisarle al dueño de la ingesta). */
export type LogSourceKind = "be" | "fe" | "unknown";

/** Una línea de log, tanto del histórico REST como del `event` del WS. El
 *  `level` NO se tipa como `LogLevel`: Vector reenvía lo que la app haya
 *  logueado y aparecen valores fuera de la enumeración (`WARN`, `NOTSET`,
 *  niveles custom). Los consumidores normalizan con `levelMeta`. */
export interface LogLine {
  ts: string;
  env: LogEnv;
  service: string;
  component: string;
  level: string;
  logger: string | null;
  lineno: number | null;
  msg: string;
  /** Sólo en los frames del WS — el histórico no los persiste. */
  container_name?: string | null;
  stream?: string | null;
  /** Traceback completo cuando la app loguea con `exc_info=True`. Multi-línea.
   *  El feed lo pinta como bloque preformateado debajo del `msg`. */
  exc_info?: string | null;
}

/** Fila de `by_env` en `GET /api/management/logs/sources`. */
export interface LogSource {
  env: LogEnv;
  kind: LogSourceKind;
  slug: string;
  component: string;
  container_name: string;
  /** Topic del WS ya armado — usarlo TAL CUAL en el `subscribe`. Prohibido
   *  concatenarlo en el cliente: si el formato cambia, el FE no se entera. */
  log_key: string;
  first_seen_at: string;
  last_seen_at: string;
  /** No reporta hace más de `stale_minutes` (default 15). */
  stale: boolean;
}

export interface LogSourceTreeComponent {
  component: string;
  log_key: string;
  stale: boolean;
}

export interface LogSourceTreeSlug {
  /** Glob de todos los componentes del slug (`logs.sandbox.gotita.*`). */
  log_key_pattern: string;
  components: LogSourceTreeComponent[];
}

/** `tree[env][kind][slug]`. Las claves de kind y slug son abiertas — un kind
 *  nuevo del catálogo aparece sin cambio de FE. */
export type LogSourceTree = Partial<
  Record<LogEnv, Record<string, Record<string, LogSourceTreeSlug>>>
>;

/** Response de `GET /api/management/logs/sources`. `by_env` trae las dos
 *  claves siempre, aunque una esté vacía — no aplanar. */
export interface ResponseFuentesLogs {
  count: number;
  by_env: Partial<Record<LogEnv, LogSource[]>>;
  tree: LogSourceTree;
}

/** Response de `GET /api/management/logs`. Orden `ts DESC` (más reciente
 *  primero) — invertir en el cliente para una consola. */
export interface ResponseBuscarLogs {
  count: number;
  logs: LogLine[];
}

export interface ParamsGetListarFuentesLogs {
  env?: LogEnv;
  /** Minutos sin reportar para marcar una fuente `stale`. Default 15. */
  stale_minutes?: number;
}

/** Filtros del histórico. Todos opcionales y combinables. Sin `since` la
 *  ventana default del server es 24h (evita escanear las 14 particiones). */
export interface ParamsGetBuscarLogs {
  env?: LogEnvFilter;
  service?: string;
  component?: string;
  logger?: string;
  /** Lista separada por coma: `ERROR,WARNING`. */
  level?: string;
  since?: string;
  until?: string;
  /** Substring ILIKE, case-insensitive. */
  q?: string;
  /** POSIX (`~*` de Postgres). Se compila en Python antes de la query: uno
   *  inválido devuelve 400 `invalid_regex`. Techo 512 chars. */
  regex?: string;
  /** Default 200, techo 2000. */
  limit?: number;
}

// ═══════════════════════════════════════════════════════════════════════
//  Pipeline RUNS — trazabilidad económica (`/api/management/pipeline/runs*`)
// ═══════════════════════════════════════════════════════════════════════
//
// ⚠ NO confundir con el cluster `Pipeline*` de arriba (línea ~281 y ~1087):
// aquel modela los JOBS de triage/design/feature y pega a
// `/api/management/pipeline/summary`. Éste modela los RUNS — la unidad es el
// **Plan (ticket)**, no el job — y pega a `/pipeline/runs`, `/runs/summary` y
// `/runs/{plan_id}`. `PipelineQuestion` (jobs) y `PipelineRunQuestion` (runs)
// son tipos distintos con el mismo concepto y campos incompatibles.
//
// Contratos verificados contra el backend real el 2026-07-30 (plan #2406,
// directiva #2368). Los EndpointDoc del catálogo cubren `/runs` (id 2940) y
// `/runs/{plan_id}` (id 2941); `/runs/summary` NO está sincronizado en el
// catálogo — su forma de acá salió de una respuesta real, no de la doc.

/** Sólo `bug` y `feature_request` entran al pipeline: los planes/tasks/
 *  directives humanos no lo ejecutan. Subconjunto de `PlanKind`. */
export type PipelineRunKind = "bug" | "feature_request";

/** Resultado del ticket. NO es `plan_status`: la whitelist de `plan_status`
 *  del builder no incluye `need_human` ni `ready_review`, así que para filtrar
 *  por esos dos hay que usar `outcome`. */
export type PipelineRunOutcome =
  | "merged" | "ready_review" | "no_fix_needed"
  | "needs_human" | "running" | "blocked" | "cancelled";

/** Fase más cara del ticket. `null` si no hay ninguna corrida registrada. */
export interface PipelineRunTopPhase {
  phase: string;
  stage: string;
  cost_usd: number;
}

/** Cuántos jobs de cada etapa tocaron el ticket. Un bug con requeue tiene
 *  `fix > 1`; un feature pasa por triage → design → feature. */
export interface PipelineRunJobCounts {
  triage: number;
  design: number;
  fix: number;
  feature: number;
}

/** Un ítem del listado = UN ticket ejecutado por el pipeline.
 *
 *  **Tres tiempos, no colapsables en "duración"**:
 *  - `agent_time_s` = Σ `duration_s` de las fases → cómputo real.
 *  - `wall_time_s`  = último fin − primer inicio → reloj de pared.
 *  - `idle_time_s`  = wall − agent → cola + espera humana + recreate del sbx.
 *
 *  Hay features con 35.000s de cómputo y 242.000s de reloj: la diferencia es
 *  un humano contestando. */
export interface PipelineRunListItem {
  /** Id del **ticket** (Plan), no de un job. Es la clave del detalle. */
  plan_id: number;
  kind: PipelineRunKind;
  title: string;
  service_slug: string | null;
  /** String plano (`"service:integraciones"`), NO un objeto anidado. */
  scope: string;
  priority: PlanPriority | null;
  plan_status: PlanStatus | null;
  outcome: PipelineRunOutcome;
  sprint_id: number | null;

  /** `null` (≠ 0) si el ticket tiene job pero ninguna corrida registrada. */
  cost_usd: number | null;
  turns: number | null;
  exec_count: number | null;
  rounds: number | null;

  /** Commits distintos sobre los que corrió un agente. `null` en todo el
   *  histórico anterior a la migración 0076 (2026-07-30): sin `base_sha` no
   *  se puede afirmar nada. **`null` y `0` significan cosas distintas y no
   *  se colapsan en la UI.** */
  generations: number | null;
  /** `> 1` = el bug de concurrencia #2381 (dos procesos sobre el mismo job).
   *  `null` en el histórico — ver `generations`. */
  workers: number | null;
  /** `generations > rounds + 1` → el pipeline tiró trabajo. `null` en el
   *  histórico — ver `generations`. */
  work_discarded: boolean | null;

  agent_time_s: number | null;
  wall_time_s: number | null;
  idle_time_s: number | null;
  input_tokens: number | null;
  output_tokens: number | null;
  models: string[];
  questions_total: number;
  questions_open: number;
  jobs: PipelineRunJobCounts;

  started_at: string | null;
  /** `null` mientras algún job siga vivo. Por eso el default de `order_by`
   *  es `-last_activity_at`: un run activo tiene que aparecer arriba. */
  finished_at: string | null;
  /** SIEMPRE poblado. */
  last_activity_at: string;
  top_phase: PipelineRunTopPhase | null;
}

/** Agregado del conjunto filtrado **COMPLETO**, no de la página.
 *
 *  ⚠ Sumar `items[].cost_usd` da otro número — y no es un bug del backend.
 *  ⚠ Está sujeto a la ACL del caller: dos devs con el mismo filtro ven
 *    totales distintos. El payload no trae con qué distinguir el alcance
 *    (FR pedida al BE: `totals.scope`). */
export interface PipelineRunsTotals {
  runs: number;
  cost_usd: number;
  avg_cost_usd: number;
  turns: number;
  exec_count: number;
  agent_time_s: number;
  wall_time_s: number;
  idle_time_s: number;
  by_kind: Record<string, { runs: number; cost_usd: number }>;
  by_outcome: Record<string, { runs: number; cost_usd: number }>;
}

export interface PipelineRunsListResponse {
  items: PipelineRunListItem[];
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
  has_more: boolean;
  totals: PipelineRunsTotals;
}

/** Whitelist ESTRICTA de `order_by`. Fuera de ella el backend devuelve
 *  **400 `invalid_order_by`**, no un default silencioso. Prefijo `-` = desc;
 *  los NULLs van al final en las dos direcciones. */
export const PIPELINE_RUN_ORDER_BY_FIELDS = [
  "last_activity_at", "started_at", "finished_at", "cost_usd", "turns",
  "wall_time_s", "agent_time_s", "idle_time_s", "rounds", "exec_count",
  "questions_total", "generations",
] as const;

export type PipelineRunOrderByField =
  (typeof PIPELINE_RUN_ORDER_BY_FIELDS)[number];

/** `order_by` completo, con el `-` opcional de desc. */
export type PipelineRunOrderBy =
  | PipelineRunOrderByField
  | `-${PipelineRunOrderByField}`;

// ---- `/pipeline/runs/summary` ---------------------------------------

export type PipelineCostBucket = "day" | "week" | "month";

/** Entrada de `by_service`. ⚠ **Forma distinta** de la de
 *  `by_stage`/`by_phase`/`by_model`: acá es `runs`/`turns` y hay
 *  `idle_time_s`; allá es `count`/`num_turns` y hay `duration_s`. Salen de
 *  queries distintas y no son intercambiables. */
export interface PipelineCostServiceEntry {
  runs: number;
  cost_usd: number;
  turns: number;
  agent_time_s: number;
  idle_time_s: number;
}

/** Entrada de `by_stage` / `by_phase` / `by_model` (summary y detalle) y de
 *  `by_round` (detalle). Ver la advertencia de `PipelineCostServiceEntry`. */
export interface PipelineCostPhaseEntry {
  cost_usd: number;
  num_turns: number;
  duration_s: number;
  count: number;
}

/** Punto de la serie temporal. ⚠ `turns`, no `num_turns`; y no trae
 *  `idle_time_s`.
 *
 *  ⚠ Agrupa por **cuándo ARRANCÓ el ticket, no por cuándo se gastó**, en TZ
 *  Argentina (no UTC). Medido: US$993 (por inicio) vs US$1.275 (por gasto
 *  real) sobre la misma ventana de 4 días. La UI lo aclara con una footnote
 *  siempre visible. */
export interface PipelineCostPeriodPoint {
  /** `YYYY-MM-DD` en TZ Argentina. */
  period: string;
  runs: number;
  cost_usd: number;
  turns: number;
  agent_time_s: number;
}

/** Costo fantasma del doble-registro (#2367) **en el summary**.
 *  ⚠ La clave de conteo es `rows`; en el detalle el mismo concepto viene
 *  como `count` (`PipelineRunDuplicates`). No es un typo de acá. */
export interface PipelineCostDuplicates {
  rows: number;
  cost_usd: number;
}

export interface PipelineCostSummaryResponse {
  totals: PipelineRunsTotals;
  /** Eco del `bucket` pedido. */
  bucket: PipelineCostBucket;
  /** Eco del `dedupe` efectivo (default server-side `true`). */
  dedupe: boolean;
  by_service: Record<string, PipelineCostServiceEntry>;
  by_phase: Record<string, PipelineCostPhaseEntry>;
  by_stage: Record<string, PipelineCostPhaseEntry>;
  by_model: Record<string, PipelineCostPhaseEntry>;
  by_period: PipelineCostPeriodPoint[];
  /** Los 5 tickets más caros del conjunto filtrado, ítems completos. */
  top_runs: PipelineRunListItem[];
  duplicates: PipelineCostDuplicates;
}

// ---- `/pipeline/runs/{plan_id}` -------------------------------------

/** Una corrida de agente. `input_md`/`result_md` se omiten a propósito
 *  server-side: son hasta 60KB por fila y un ticket tiene hasta 124 fases. */
export interface PipelineRunPhase {
  id: number;
  phase: string;
  stage: string | null;
  round: number | null;
  model: string | null;
  outcome: string | null;
  started_at: string | null;
  /** ⚠ `ended_at`, NO `finished_at` — ese nombre sólo existe en `run` y en
   *  `jobs[]`. Escribirlo mal degrada en silencio a `undefined`. */
  ended_at: string | null;
  /** `false` = el inicio se derivó de `created_at - duration_s` (el
   *  `started_at` real llegó con la migración 0075 y el histórico no se
   *  backfilleó). No invalida el costo ni la duración: sólo la posición en
   *  el eje temporal. */
  exact_start: boolean;
  duration_s: number | null;
  /** `null` + `overlaps_previous: true` **NO es dato faltante**: es un
   *  inicio derivado que pisa el fin de la fase anterior. El server ya
   *  convierte los gaps negativos en `null` — si el FE resta timestamps por
   *  su cuenta, los va a ver. */
  gap_before_s: number | null;
  overlaps_previous: boolean;
  /** ⚠ `num_turns`, NO `turns` (ese nombre es el del listado). */
  num_turns: number | null;
  cost_usd: number | null;
  input_tokens: number | null;
  output_tokens: number | null;
  cache_read_tokens: number | null;
  cache_creation_tokens: number | null;
  has_transcript: boolean;
  /** Proceso que la corrió. `null` en el histórico (pre-migración 0076).
   *  Dos fases del mismo `(phase, round)` con workers **distintos** =
   *  concurrencia (#2381); con el **mismo** worker y métricas idénticas =
   *  doble-record (#2367). Antes eran indistinguibles. */
  worker: string | null;
  /** Commit sobre el que corrió. `null` en el histórico. Longitud: 12 chars
   *  (short) en las respuestas observadas — comparar con `shaMatches`, nunca
   *  con `===` (peculiaridad #13 del CLAUDE.md). */
  base_sha: string | null;
  job: { fix: number | null; feature: number | null; triage: number | null; design: number | null };
  /** Id de la fase que sobrevivió al dedupe. `!= null` ⇒ esta fila **no**
   *  suma: `run` y `by_*` la excluyen, `phases[]` la incluye. */
  duplicate_of: number | null;
}

/** Entrada de `by_round[]` — array, no mapa (el `round` va adentro). */
export interface PipelineRunRoundEntry extends PipelineCostPhaseEntry {
  round: number;
}

/** Pregunta del pipeline a un humano. ⚠ NO es `PipelineQuestion` (el tipo de
 *  los jobs, línea ~789): campos incompatibles. Acá `answered_by` es el email
 *  directo, NO `answered_by_email` ni `answered_by_dev_id`. */
export interface PipelineRunQuestion {
  id: number;
  job_kind: string;
  job_id: number;
  round: number | null;
  kind: string;
  status: string;
  synthetic: boolean;
  asked_at: string;
  answered_at: string | null;
  answered_by: string | null;
  /** Espera en segundos. `null` mientras la pregunta siga abierta. */
  wait_s: number | null;
}

export interface PipelineRunJobRef {
  kind: string;
  id: number;
  status: string;
  attempts: number;
  rounds: number | null;
  requested_at: string | null;
  picked_at: string | null;
  finished_at: string | null;
  /** Espera en COLA. Distinta de la espera humana (`questions[].wait_s`);
   *  entre las dos explican el `idle_time_s` del listado. */
  queue_wait_s: number | null;
  last_error: string | null;
}

export interface PipelineRunEvent {
  kind: string;
  actor: string | null;
  ts: string;
  payload: Record<string, unknown> | null;
}

/** Costo fantasma **en el detalle**. ⚠ La clave de conteo es `count`; en el
 *  summary el mismo concepto viene como `rows`. */
export interface PipelineRunDuplicates {
  count: number;
  cost_usd: number;
}

/** Confiabilidad del eje temporal. **Mirarlo ANTES de dibujar un waterfall
 *  exacto**: `exact_ratio: 0.0` es el valor de todo el panel histórico. */
export interface PipelineRunTimelineQuality {
  phases: number;
  exact_starts: number;
  derived_starts: number;
  overlaps: number;
  /** 0..1. `< 1` ⇒ hay inicios derivados. */
  exact_ratio: number;
  note: string | null;
}

export interface PipelineRunDetailResponse {
  run: PipelineRunListItem;
  /** ⚠ Incluye las filas duplicadas (marcadas con `duplicate_of`); `run` y
   *  `by_*` NO. Sumar esto sin filtrar da más que `run.cost_usd`. */
  phases: PipelineRunPhase[];
  by_phase: Record<string, PipelineCostPhaseEntry>;
  by_stage: Record<string, PipelineCostPhaseEntry>;
  by_model: Record<string, PipelineCostPhaseEntry>;
  by_round: PipelineRunRoundEntry[];
  questions: PipelineRunQuestion[];
  jobs: PipelineRunJobRef[];
  events: PipelineRunEvent[];
  duplicates: PipelineRunDuplicates;
  timeline_quality: PipelineRunTimelineQuality;
}

// ---- Operativa BE (sprint 128, plan #2528) ------------------------------
// Los shapes de esta sección son los que devolvieron los EndpointDocs de
// Giuliano el 2026-08-02 (`get_endpoint_doc service_slug=mcp`). El plan
// original tenía algunas variantes que quedaron desactualizadas — la
// realidad de los docs manda.

/** Estado de un comando/exec/migrate/restart de operativa BE. */
export type ProdCommandStatus =
  | "requested"
  | "running"
  | "success"
  | "failed"
  | "request_failed";

/** Política de migración del proyecto según el hook:
 *   - `off` — auto_migrate desactivado.
 *   - `allowlist` — sólo apps enumeradas en MIGRATE_APPS.
 *   - `generic` — apps de la app label (default para authentication).
 *   - `full` — catálogo completo (raro; evita usar).
 *  La UI la muestra para explicar decisiones automáticas. */
export type MigrateMode = "off" | "allowlist" | "generic" | "full";

/** Bloque `remote.last_migration` de `BeProdStatusItem.remote`. Reporta la
 *  última `apply` que ejecutó el hook para ese proyecto.
 *
 *  ⚠ `for_current_version: false` = ese apply corresponde a OTRA versión
 *  (ver `.version`) — la imagen desplegada NUNCA aplicó migraciones. La
 *  UI lo pinta como warning "versión anterior". `null` (fuera de esta
 *  interface, en el padre) = el hook nunca migró ese proyecto. */
export interface LastMigrationInfo {
  version: string;
  for_current_version: boolean;
  at: string;
  ok: boolean;
  applied_apps: string[];
  pending_after: Record<string, string[]>;
  error: string | null;
}

/** `remote.last_deploy` — resumen enriquecido de la última orden
 *  asíncrona que aplicó el hook de `.1` (fuente de verdad remota). Trae
 *  metadatos operativos que la fila local `BeDeployRequest` no tiene:
 *  timestamps de start/finish, `source_ip` del caller original,
 *  `error_message` cuando `status='failed'`.
 *
 *  ⚠ `requested_by` es un STRING (email), no el objeto expandido que trae
 *  la fila local (`BeDeployRequest.requested_by: BeDeployRequestedBy`).
 *  El hook no persiste el `dev_id`, sólo el email. */
export interface BeProdLastDeploy {
  id: number;
  project: string;
  dir: string;
  version: string;
  recreate: RecreateKind;
  status: BeDeployStatus;
  requested_by: string;
  source_ip: string;
  started_at: string;
  finished_at: string | null;
  error_message: string | null;
  created_at: string;
}

/** Historial local de órdenes por proyecto (`promotions.last/history`).
 *  Cada fila es un `BeDeployRequest` completo — el mismo shape que
 *  devuelve `GET /services/deploys`. La API expone también `service_slug`
 *  al top-level del bloque promotions. */
export interface BeProdPromotions {
  /** Copia del service_slug del padre. Redundante pero está en el wire. */
  service_slug?: string;
  last: BeDeployRequest | null;
  history: BeDeployRequest[];
}

/** Sub-bloque `.remote` de `BeProdStatusItem`. `null` en el padre cuando
 *  `remote_reachable: false` (host caído). Los campos operativos
 *  (`auto_migrate`, `migrate_mode`, `last_migration`, `last_deploy`) viven
 *  ACÁ y no al top-level del item.
 *
 *  ⚠ No confundir con `ProdRemote` (línea ~2348) — ése cubre
 *  `/registry/prod-status` (FE, mounts de sandbox/prod). Este cubre el BE. */
export interface BeProdStatusRemote {
  project: string;
  dir: string;
  /** Tag timestamp (`2026-08-02t1223`), NO SHA. Comparar por igualdad
   *  literal — no aplica `shaMatch`. */
  current_version: string | null;
  auto_migrate: boolean;
  migrate_mode: MigrateMode;
  last_migration: LastMigrationInfo | null;
  last_deploy: BeProdLastDeploy | null;
}

export interface BeProdStatusItem {
  service_slug: string;
  remote: BeProdStatusRemote | null;
  promotions: BeProdPromotions | null;
}

export interface UnmappedRemoteProject {
  project_name: string;
  running: boolean;
}

/** Response de `GET /api/management/services/prod-status`. */
export interface BeProdStatusResponse {
  items: BeProdStatusItem[];
  remote_reachable: boolean;
  remote_error: string | null;
  /** Sólo admin: projects que .1 conoce pero ningún Service mapea por
   *  `registry_project_prefix` — gap de catálogo, no error. */
  unmapped_remote_projects?: UnmappedRemoteProject[];
}

/** Snapshot en vivo de un proyecto en `MigrationsLiveResponse.projects[]`.
 *  Trae lo que se aplicaría si se dispara `POST /migrate`. */
export interface MigrationsLiveProject {
  service_slug: string;
  project: string;
  version: string | null;
  /** `false` = la sonda no pudo dar veredicto (`error` explica). NO
   *  significa "hay drift". */
  ok: boolean;
  error: string | null;
  checked_at: number;
  settings_module: string;
  mode: MigrateMode;
  applied_now: string[];
  /** `{ app: [conflict_files] }`. Con contenido → deploy/migrate aborta. */
  conflicts: Record<string, string[]>;
  /** Nombres de apps con drift (lo que un migrate va a aplicar). */
  dirty_apps: string[];
  /** `{ app: [nombres de migraciones pendientes] }`. */
  pending: Record<string, string[]>;
  /** `admin`/`sessions`/`auth`/`abstract` — colapsado por default. */
  out_of_scope_pending: Record<string, string[]>;
  /** Typos en `MIGRATE_APPS`. */
  unknown_apps: string[];
  apps_total: number;
  /** `true` = respuesta desde cache del hook (60s). */
  cached: boolean;
  auto_migrate: boolean;
  migrate_mode: MigrateMode;
}

/** Response de `GET /api/management/services/{slug}/migrations`.
 *  El endpoint devuelve una LISTA (un solo proyecto hoy — pero shape
 *  plural). */
export interface MigrationsLiveResponse {
  projects: MigrationsLiveProject[];
}

/** Snapshot histórico de migraciones. Trae `phase: detect | apply` — el
 *  par comparte `deploy_id` (cruzar por ese id para \"qué migró el deploy N\").
 *  `deploy_id: null` = lectura suelta de `/migrations` que cambió el
 *  estado, no un deploy. */
export interface MigrationSnapshot {
  id: number;
  project: string;
  deploy_id: number | null;
  phase: "detect" | "apply";
  version: string | null;
  mode: MigrateMode;
  ok: boolean;
  conflicts: Record<string, string[]>;
  dirty_apps: string[];
  pending: Record<string, string[]>;
  /** Nombres de migraciones aplicadas en un `apply` — no viene en `detect`. */
  applied_now: string[];
  error: string | null;
  created_at: string;
}

/** Response de `GET /api/management/services/{slug}/migrations/history`.
 *  Key es `snapshots` (no `items`). Sin `count` top-level — se derivan de
 *  la longitud + estado del paginador. */
export interface MigrationsHistoryResponse {
  snapshots: MigrationSnapshot[];
}

/** Body de `POST /migrate`. `version` opcional (default: la de
 *  `.deploy-history` del hook). */
export interface PostMigrateBody {
  version?: string;
}

/** Body de `POST /restart`. `services` vacío u omitido = todo el compose. */
export interface PostRestartBody {
  services?: string[];
}

/** Body de `POST /exec`. `command` sin el prefijo `python manage.py`. */
export interface PostExecBody {
  command: string;
  args?: string[];
  service?: string;
}

/** Response de `POST /migrate` y `POST /restart` — extiende `BeDeployRequest`
 *  con el bloque `remote` de aceptación del hook. Mismo shape que
 *  `PostBeDeployResponse`. Los tres endpoints devuelven 202 async. */
export interface PostBeOperationResponse extends BeDeployRequest {
  remote: BeDeployRemote;
}

/** Row local de `command_request`. Análogo de `BeDeployRequest` para
 *  `/exec`. Los shapes se parecen a propósito (la UI del historial es la
 *  misma) pero `command`/`args` reemplazan a `version`/`recreate`. */
export interface CommandRequest {
  id: number;
  service_slug: string;
  project: string;
  command: string;
  args: string[];
  status: ProdCommandStatus;
  detail?: string | null;
  remote_deploy_id: number | null;
  requested_by: BeDeployRequestedBy;
  created_at: string;
}

/** Response de `POST /exec`. */
export interface PostExecResponse extends CommandRequest {
  remote: BeDeployRemote;
}

export interface CommandsListItem {
  service_slug: string;
  last: CommandRequest | null;
  history: CommandRequest[];
}

/** Response de `GET /api/management/services/commands`. */
export interface CommandsResponse {
  items: CommandsListItem[];
  count: number;
}
