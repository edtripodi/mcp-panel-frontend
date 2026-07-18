/** Friendly labels para conceptos del modelo del MCP que NO viven en DB.
 *
 *  Para `team_kind` la fuente es `useTeamKinds()` (en `teamKinds.ts`) —
 *  data-driven. Acá sólo lo estático: scope_type, plan_status y plan_kind
 *  son enums fijos del modelo del MCP. */
import type {
  AuditAction, DesignJobStatus, FeatureJobStatus, FeatureVerdict,
  FixJobLastError, MountEventKind, MountPrioritySlug,
  NoteStatus, PlanKind, PlanPendingKind, PlanPipelineAwaiting,
  PlanPriority, PlanStatus, ScopeType,
  TriageClassification, TriageJobStatus,
} from "./types";

export interface ScopeTypeLabel {
  label: string;
  description: string;
  /** True si scope_id se elige de un catálogo (services / frontend_projects).
   *  False si es texto libre (cross) o no aplica (global). */
  hasCatalog: boolean;
}

export const SCOPE_TYPE_LABELS: Record<ScopeType, ScopeTypeLabel> = {
  service: {
    label: "Servicio (backend)",
    description: "El miembro opera sobre un backend Django concreto. scope_id = slug del Service.",
    hasCatalog: true,
  },
  frontend_project: {
    label: "Proyecto frontend",
    description: "El miembro opera sobre un proyecto React. scope_id = slug del FrontendProject.",
    hasCatalog: true,
  },
  cross: {
    label: "Cross-stack",
    description: "Etiqueta libre que cruza múltiples stacks (ej. \"rendiciones-payments\"). scope_id es ad-hoc.",
    hasCatalog: false,
  },
  global: {
    label: "Global",
    description: "Aplica a cualquier scope. scope_id se fija a \"*\".",
    hasCatalog: false,
  },
};

/** Helper: friendly label de un scope_type. Falls back al slug si es desconocido. */
export function scopeTypeLabel(slug: string): string {
  return (SCOPE_TYPE_LABELS as Record<string, ScopeTypeLabel>)[slug]?.label ?? slug;
}

// ---- Plans: status + kind --------------------------------------------

export const PLAN_STATUS_LABELS: Record<PlanStatus, string> = {
  draft: "Borrador",
  triaging: "En triage",
  open: "Abiertos",
  in_progress: "En progreso",
  ready_review: "Para revisar",
  need_human: "Necesita humano",
  answered: "Respondido",
  done: "Finalizado",
  fixed: "Resuelto",
  cancelled: "Cancelados",
};

export const PLAN_KIND_LABELS: Record<PlanKind, string> = {
  directive: "Directiva",
  plan: "Plan",
  task: "Tarea",
  bug: "Bug",
  feature_request: "Feature request",
};

export const PLAN_PRIORITY_LABELS: Record<PlanPriority, string> = {
  low: "Baja",
  med: "Media",
  high: "Alta",
  critical: "Crítica",
};

export function planStatusLabel(slug: string): string {
  return (PLAN_STATUS_LABELS as Record<string, string>)[slug] ?? slug;
}

export function planKindLabel(slug: string): string {
  return (PLAN_KIND_LABELS as Record<string, string>)[slug] ?? slug;
}

export function planPriorityLabel(slug: string | null | undefined): string {
  if (!slug) return "Sin prioridad";
  return (PLAN_PRIORITY_LABELS as Record<string, string>)[slug] ?? slug;
}

// ---- Pipeline autofix / feature: awaiting + pending_kind -------------
//
// Labels y colores para el badge del listado (columna Pipeline) y para
// la tira de chips-toggle "Pendientes" en PlansFilters. Mapean los enums
// que el BE devuelve por item (`pipeline.awaiting`) y por summary
// (`awaiting_by_kind`).

export const PLAN_PIPELINE_AWAITING_LABELS: Record<PlanPipelineAwaiting, string> = {
  answer_design: "Contestar diseño",
  approve_design: "Aprobar diseño",
  answer_feature: "Contestar preguntas",
  approve_merge: "Aprobar merge",
  merge: "Mergear",
  attention: "Requiere atención",
};

export const PLAN_PENDING_KIND_LABELS: Record<PlanPendingKind, string> = {
  question: "Preguntas",
  approval: "Aprobaciones",
  attention: "Atención",
};

/** Color token HeroUI por categoría UX. Alinea la barra de filtros con
 *  la columna Pipeline: contestar=primary (info), aprobar=warning
 *  (bloqueo suave), atención=danger (need_human/failed). */
export const PLAN_PENDING_KIND_COLOR: Record<
  PlanPendingKind,
  "primary" | "warning" | "danger"
> = {
  question: "primary",
  approval: "warning",
  attention: "danger",
};

// ---- Plan events: kind labels ----------------------------------------
//
// Slugs del audit log de PlanEvent (`GET /plans/{id}/events`). El back los
// emite en snake_case; este map les pone nombre legible para el chip de
// timeline. Incluye los kinds del bot auto-fix (`answered`, `need_human`,
// `ready_review`, `fix_job_queued`, `autofix_claimed`) además de los del
// modelo base.

export const PLAN_EVENT_KIND_LABELS: Record<string, string> = {
  created: "Creado",
  viewed: "Visto",
  assigned: "Asignado",
  started_work: "Empezó a trabajar",
  claimed: "Reclamado",
  derivated: "Derivado",
  priority_changed: "Cambio de prioridad",
  deadline_changed: "Cambio de deadline",
  comment: "Comentario",
  status_changed: "Cambio de estado",
  fixed: "Resuelto",
  reopened: "Reabierto",
  triage_ai: "Triage IA",
  reclassified: "Reclasificado",
  reclassify: "Reclasificado",
  kind_changed: "Cambio de tipo",
  fix_job_queued: "Encolado para el bot",
  autofix_claimed: "Bot tomó el bug",
  answered: "Bot respondió",
  need_human: "Bot se trabó",
  ready_review: "Listo para revisar",
  // Pipeline de features (cross-plan `GET /plan_events` + per-plan events).
  feasibility: "Factibilidad evaluada",
  triage_routed: "Triage ruteado",
  triage_done: "Triage completado",
  design_questions: "Designer preguntó",
  design_answered: "Diseño respondido",
  design_ready: "Diseño listo",
  design_approved: "Diseño aprobado",
  feature_queued: "Feature encolado",
  feature_questions: "Executor preguntó",
  feature_ready_review: "Feature para revisar",
  feature_merged: "Feature mergeado",
};

export function planEventKindLabel(slug: string): string {
  return PLAN_EVENT_KIND_LABELS[slug] ?? slug;
}

// ---- Notes: status labels --------------------------------------------

export const NOTE_STATUS_LABELS: Record<NoteStatus, string> = {
  open: "Activas",
  archived: "Archivadas",
};

export function noteStatusLabel(slug: string): string {
  return (NOTE_STATUS_LABELS as Record<string, string>)[slug] ?? slug;
}

// ---- Sprints: status labels + color ---------------------------------

export const SPRINT_STATUS_VALUES = [
  "draft", "active", "closed", "cancelled",
] as const;

export const SPRINT_STATUS_LABELS: Record<string, string> = {
  draft: "Borradores",
  active: "Activos",
  closed: "Cerrados",
  cancelled: "Cancelados",
};

export function sprintStatusLabel(slug: string): string {
  return SPRINT_STATUS_LABELS[slug] ?? slug;
}

export type SprintChipColor =
  | "default" | "success" | "warning" | "danger" | "primary";

export function sprintStatusColor(status: string): SprintChipColor {
  if (status === "active") return "success";
  if (status === "draft") return "primary";
  if (status === "closed") return "default";
  if (status === "cancelled") return "warning";
  return "default";
}

// ---- Audit: action labels + color heuristic --------------------------

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  create_team_role: "Crear team",
  update_team_role: "Editar team",
  delete_team_role: "Borrar team",
  add_member: "Agregar miembro",
  remove_member: "Quitar miembro",
  bulk_add_members: "Alta masiva de miembros",
  grant_capability: "Otorgar capability",
  revoke_grant: "Revocar grant",
  claim_task: "Claim de task",
};

export function auditActionLabel(slug: string): string {
  return (AUDIT_ACTION_LABELS as Record<string, string>)[slug] ?? slug;
}

// ---- Fix jobs: last_error ("por qué falló la corrida") --------------
//
// El BE devuelve `last_error` como string libre (no enum estable): mezcla
// slugs conocidos (`need_login_llm`) con categorías tipo `<slug>: <detalle>`
// y con mensajes narrativos largos. El registry acá cubre los slugs que
// sabemos triagear semánticamente (label + tooltip + color). Para el resto
// caemos a un fallback que trunca el label y preserva el texto completo en
// el tooltip.

export interface FixJobLastErrorMeta {
  label: string;
  /** Explicación breve y legible del error. Nunca contiene el raw dump del
   *  BE — para narrativa larga o valores libres usar `detail`. Segura para
   *  renderear inline (chip tooltip, banner). */
  tooltip: string;
  /** Color HeroUI de chip / bloque. `warning` para pausas recuperables
   *  (bot vuelve solo cuando la infra se recupera); `danger` para fallas
   *  que requieren intervención humana; `default` para desconocidos. */
  color: "warning" | "danger" | "default";
  /** Texto crudo del BE cuando existe (fallback no clasificado o detalle
   *  después del `:` en prefijo conocido). El consumer decide si mostrarlo
   *  y con qué contenedor (típicamente colapsable en el banner). No debe
   *  meterse en el tooltip del chip porque puede pesar KBs. */
  detail?: string | null;
  /** True si el BE guarda este marker como valor **bare** (sin sufijo
   *  `: detalle`), de modo que el filtro `?last_error=<slug>` (exact-match,
   *  id 2389) lo matchea. Los categorizados (`claim_for_autofix: xxx`,
   *  `reaped: xxx`) se guardan CON sufijo → el exact-match del slug base no
   *  matchea, así que NO son filtrables server-side hoy. Pendiente que el BE
   *  matchee por prefijo/categoría para poder togglearlos. */
  exactFilterable?: boolean;
}

export const FIX_JOB_LAST_ERROR_META: Record<string, FixJobLastErrorMeta> = {
  need_login_llm: {
    label: "Bot desloguado",
    tooltip:
      "El proceso del bot está desloguado (`Not logged in · Please run /login`). "
      + "El worker reencola con backoff de 5 min sin consumir intentos. "
      + "Cuando el admin loguee, sigue solo.",
    color: "warning",
    exactFilterable: true,
  },
  claim_for_autofix: {
    label: "Claim rechazado",
    tooltip:
      "El worker no pudo claimear el plan para auto-fix (`already_claimed` "
      + "u otro motivo). Revisar el estado actual del plan y sus fix_jobs.",
    color: "default",
  },
  reaped: {
    label: "Reaped",
    tooltip:
      "El worker reapeó la corrida por quedar colgada más allá del umbral "
      + "(sin heartbeat). Revisar que el plan haya quedado en un estado "
      + "consistente antes de reintentar.",
    color: "danger",
  },
};

/** True si `raw` es un slug estable del registry. Útil para aggregate
 *  counts que quieren agrupar solo por kinds conocidos y no explotar con
 *  mensajes narrativos únicos. */
export function isKnownFixJobLastError(
  raw: string | null | undefined,
): boolean {
  if (!raw) return false;
  return FIX_JOB_LAST_ERROR_META[raw] !== undefined
    || FIX_JOB_LAST_ERROR_META[categoryOf(raw)] !== undefined;
}

/** Slug canónico del registry al que pertenece `raw` (match exacto, o
 *  categoría antes de `:`), o `null` si no es un last_error conocido.
 *  Es el valor exacto que el BE indexa para el filtro `?last_error=`
 *  (EndpointDoc id 2389), así que sirve para togglear el filtro server-side
 *  agrupando `claim_for_autofix: xxx` bajo su slug base `claim_for_autofix`. */
export function fixJobLastErrorSlug(
  raw: string | null | undefined,
): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (FIX_JOB_LAST_ERROR_META[trimmed]) return trimmed;
  const category = categoryOf(trimmed);
  if (category && FIX_JOB_LAST_ERROR_META[category]) return category;
  return null;
}

const LABEL_MAX_LEN = 32;

/** Resuelve un `last_error` (slug o mensaje libre) a `{label, tooltip, color}`.
 *  Prioridad: (1) match exacto en el registry; (2) prefijo antes de `:` que
 *  matchee un slug conocido (categoría + detalle); (3) fallback genérico
 *  con label truncado y tooltip completo. */
export function fixJobLastErrorMeta(
  raw: FixJobLastError | string | null | undefined,
): FixJobLastErrorMeta | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;

  const exact = FIX_JOB_LAST_ERROR_META[trimmed];
  if (exact) return { ...exact, detail: null };

  const category = categoryOf(trimmed);
  const catMeta = category ? FIX_JOB_LAST_ERROR_META[category] : null;
  if (catMeta) {
    return {
      label: catMeta.label,
      tooltip: catMeta.tooltip,
      color: catMeta.color,
      detail: trimmed,
    };
  }

  const truncated = trimmed.length > LABEL_MAX_LEN
    ? trimmed.slice(0, LABEL_MAX_LEN - 1) + "…"
    : trimmed;
  return {
    label: truncated,
    tooltip:
      "El bot devolvió un mensaje libre que no coincide con ningún error "
      + "conocido. Abrí el detalle del fix_job para leer el mensaje completo.",
    color: "default",
    detail: trimmed,
  };
}

/** Prefijo antes de un `:` — usamos como "categoría" para agrupar valores
 *  tipo `claim_for_autofix: already_claimed` con su slug base. Empty si
 *  no aplica el patrón. */
function categoryOf(raw: string): string {
  const idx = raw.indexOf(":");
  if (idx <= 0 || idx > 40) return "";
  return raw.slice(0, idx).trim();
}

export type AuditChipColor =
  | "default" | "success" | "warning" | "danger" | "primary";

/** Categoría visual del action — heurística por prefijo para que actions
 *  futuras del back caigan en una familia razonable sin tocar el FE. */
export function auditActionColor(action: string): AuditChipColor {
  if (
    action.startsWith("delete_") ||
    action.startsWith("remove_") ||
    action === "revoke_grant"
  ) return "danger";
  if (
    action.startsWith("create_") ||
    action.startsWith("add_") ||
    action.startsWith("bulk_add_") ||
    action === "grant_capability"
  ) return "success";
  if (action.startsWith("update_")) return "warning";
  if (action === "claim_task") return "primary";
  return "default";
}

// ---- Feature pipeline: status + classification + verdict ------------
//
// Labels + color HeroUI para las bandejas de /pipeline (triage → design →
// feature). Status enums permisivos (el union tipa `| string`): el helper
// cae al slug crudo si el BE agrega un estado nuevo.

export type JobChipColor =
  | "default" | "primary" | "secondary" | "success" | "warning" | "danger";

// -- Triage --
export const TRIAGE_JOB_STATUS_LABELS: Record<string, string> = {
  queued: "En cola",
  running: "Ejecutando",
  done: "Completado",
  failed: "Falló",
};

export function triageJobStatusLabel(slug: string): string {
  return TRIAGE_JOB_STATUS_LABELS[slug] ?? slug;
}

export function triageJobStatusColor(status: TriageJobStatus | string): JobChipColor {
  if (status === "done") return "success";
  if (status === "running") return "primary";
  if (status === "queued") return "default";
  if (status === "failed") return "danger";
  return "default";
}

export const TRIAGE_CLASSIFICATION_LABELS: Record<string, string> = {
  bug: "Bug",
  acceptable_mod: "Modificación aceptable",
  feature: "Feature",
  complex: "Compleja",
  split: "Dividir",
};

export function triageClassificationLabel(slug: string | null | undefined): string {
  if (!slug) return "Sin clasificar";
  return TRIAGE_CLASSIFICATION_LABELS[slug] ?? slug;
}

export function triageClassificationColor(
  cls: TriageClassification | string | null | undefined,
): JobChipColor {
  if (cls === "bug") return "danger";
  if (cls === "complex") return "warning";
  if (cls === "acceptable_mod") return "primary";
  if (cls === "feature") return "secondary";
  if (cls === "split") return "default";
  return "default";
}

// -- Design --
// `approved` es el status terminal post-approve (bug MCP #2019 p2). Antes
// del fix, el design_job se quedaba en `ready` para siempre y el panel
// pintaba "Listo para aprobar" incluso después de aprobar → habilitaba
// re-aprobar (doble encolado). El chip terminal va con color `default`
// (muted) para separarlo visualmente del `ready` accionable (success).
// `cancelled` es terminal escrito por `close_plan` o `ticket_op(cancel_design)`
// (FR MCP #2041 — antes declarado pero ningún camino lo escribía).
export const DESIGN_JOB_STATUS_LABELS: Record<string, string> = {
  queued: "En cola",
  running: "Ejecutando",
  awaiting_answers: "Espera respuesta",
  ready: "Listo para aprobar",
  approved: "Aprobado",
  failed: "Falló",
  cancelled: "Cancelado",
};

export function designJobStatusLabel(slug: string): string {
  return DESIGN_JOB_STATUS_LABELS[slug] ?? slug;
}

export function designJobStatusColor(status: DesignJobStatus | string): JobChipColor {
  if (status === "ready") return "success";
  if (status === "awaiting_answers") return "warning";
  if (status === "running") return "primary";
  if (status === "queued") return "default";
  if (status === "approved") return "default";
  if (status === "failed") return "danger";
  if (status === "cancelled") return "default";
  return "default";
}

// -- Feature (executor) --
// `ready_review` (legacy) y `awaiting_merge` (nuevo) conviven: el BE está en
// medio de renombre. Ambos significan "aprobar merge". Idem `running` y su
// alias más granular `implementing`.
export const FEATURE_JOB_STATUS_LABELS: Record<string, string> = {
  queued: "En cola",
  running: "Ejecutando",
  implementing: "Implementando",
  awaiting_answers: "Espera respuesta",
  verifying: "Verificando",
  ready_review: "Para revisar",
  awaiting_merge: "Para revisar",
  need_human: "Necesita humano",
  merged: "Mergeado",
  failed: "Falló",
  cancelled: "Cancelado",
};

export function featureJobStatusLabel(slug: string): string {
  return FEATURE_JOB_STATUS_LABELS[slug] ?? slug;
}

export function featureJobStatusColor(status: FeatureJobStatus | string): JobChipColor {
  if (status === "merged" || status === "ready_review" || status === "awaiting_merge") return "success";
  if (status === "awaiting_answers" || status === "verifying") return "warning";
  if (status === "running" || status === "implementing") return "primary";
  if (status === "queued") return "default";
  if (status === "need_human" || status === "failed") return "danger";
  if (status === "cancelled") return "default";
  return "default";
}

// -- Verdicts del executor (V1 diff / V2 e2e / V3 seguridad) --
export const FEATURE_VERDICT_LABELS: Record<string, string> = {
  pass: "OK",
  review: "Revisar",
  fail: "Falla",
};

export function featureVerdictLabel(slug: string | null | undefined): string {
  if (!slug) return "Sin veredicto";
  return FEATURE_VERDICT_LABELS[slug] ?? slug;
}

export function featureVerdictColor(v: FeatureVerdict | string | null | undefined): JobChipColor {
  if (v === "pass") return "success";
  if (v === "review") return "warning";
  if (v === "fail") return "danger";
  return "default";
}

/** Etiqueta corta por `validator_key` del executor. Permisivo: si el
 *  validator no está mapeado, cae a un title-case defensivo del slug (para
 *  no perder validators nuevos que sume el bot). */
// Panel del feature_worker: `feat_v_{diff, conventions, e2e_feature,
// blast_radius, security}` + `feat_global` (plan 1785). `e2e` queda
// para retro-compat con corridas viejas; `e2e_design` cubre el panel
// del designer. Etiquetas cortas para chips; los headings del markdown
// usan las versiones largas de `humanizeValidatorHeadings`.
export const FEATURE_VERDICT_KEY_LABELS: Record<string, string> = {
  diff: "Diff",
  conventions: "Convenciones",
  e2e: "E2E",
  e2e_feature: "E2E",
  e2e_design: "E2E",
  security: "Seguridad",
  blast_radius: "Blast radius",
  global: "Global",
  design_fidelity: "Fidelidad al diseño",
  merge_conflict: "Conflicto de merge",
};

export function featureVerdictKeyLabel(key: string): string {
  const mapped = FEATURE_VERDICT_KEY_LABELS[key];
  if (mapped) return mapped;
  return key
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((w) => w[0]?.toUpperCase() + w.slice(1))
    .join(" ");
}

// ---- Sandbox mount: priority + event kinds --------------------------

export const MOUNT_PRIORITY_LABELS: Record<MountPrioritySlug, string> = {
  low: "Baja",
  med: "Media",
  high: "Alta",
  critical: "Crítica",
};

export function mountPriorityLabel(slug: string): string {
  return (MOUNT_PRIORITY_LABELS as Record<string, string>)[slug] ?? slug;
}

/** Kinds del `mount_event` que emite `tools.mount`. Confirmados en runtime
 *  contra `GET /mount/history` de `invoicer` (2026-07-04). */
export const MOUNT_EVENT_KIND_LABELS: Record<string, string> = {
  granted: "Concedido",
  claimed: "Reclamado",
  released: "Liberado",
  renewed: "Renovado",
  preempted: "Preemptado",
  queued: "Encolado",
  expired: "Expirado",
  worktree_created: "Worktree creado",
  worktree_removed: "Worktree borrado",
};

export function mountEventKindLabel(slug: string): string {
  return MOUNT_EVENT_KIND_LABELS[slug] ?? slug;
}

export type MountEventChipColor =
  | "default" | "success" | "warning" | "danger" | "primary";

export function mountEventKindColor(kind: MountEventKind | string): MountEventChipColor {
  if (kind === "granted" || kind === "claimed" || kind === "worktree_created") {
    return "success";
  }
  if (kind === "released" || kind === "worktree_removed") return "default";
  if (kind === "renewed") return "primary";
  if (kind === "queued") return "warning";
  if (kind === "preempted" || kind === "expired") return "danger";
  return "default";
}
