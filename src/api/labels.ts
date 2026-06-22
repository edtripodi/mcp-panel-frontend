/** Friendly labels para conceptos del modelo del MCP que NO viven en DB.
 *
 *  Para `team_kind` la fuente es `useTeamKinds()` (en `teamKinds.ts`) —
 *  data-driven. Acá sólo lo estático: scope_type, plan_status y plan_kind
 *  son enums fijos del modelo del MCP. */
import type {
  NoteStatus, PlanKind, PlanPriority, PlanStatus, ScopeType,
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
  open: "Abiertos",
  in_progress: "En progreso",
  ready_review: "Para revisar",
  need_human: "Necesita humano",
  done: "Finalizado",
  fixed: "Resuelto",
  cancelled: "Cancelados",
};

export const PLAN_KIND_LABELS: Record<PlanKind, string> = {
  directive: "Directiva",
  plan: "Plan",
  task: "Tarea",
  bug: "Bug",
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

// ---- Notes: status labels --------------------------------------------

export const NOTE_STATUS_LABELS: Record<NoteStatus, string> = {
  open: "Activas",
  archived: "Archivadas",
};

export function noteStatusLabel(slug: string): string {
  return (NOTE_STATUS_LABELS as Record<string, string>)[slug] ?? slug;
}
