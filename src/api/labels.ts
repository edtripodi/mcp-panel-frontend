/** Friendly labels para conceptos del modelo del MCP que NO viven en DB.
 *
 *  Para `team_kind` la fuente es `useTeamKinds()` (en `teamKinds.ts`) —
 *  data-driven. Acá sólo lo estático: scope_type, plan_status y plan_kind
 *  son enums fijos del modelo del MCP. */
import type {
  AuditAction, NoteStatus, PlanKind, PlanPriority, PlanStatus, ScopeType,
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
