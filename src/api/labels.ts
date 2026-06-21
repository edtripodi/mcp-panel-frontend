/** Friendly labels para conceptos del modelo del MCP que NO viven en DB.
 *
 *  Para `team_kind` la fuente es `useTeamKinds()` (en `teamKinds.ts`) —
 *  data-driven. Acá sólo lo estático: scope_type es enum fijo del modelo
 *  de `Membership`. */
import { ScopeType } from "./types";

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
