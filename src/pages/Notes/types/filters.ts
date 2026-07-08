import type { NoteStatus, PlanPriority } from "../../../api/types";

/** Vista activa: separa las notas open de las archived, o muestra ambas.
 *  Mapea directamente a `?status=` del endpoint (`open|archived|all`). */
export type NotesView = "active" | "archived" | "all";

export const NOTES_VIEW_VALUES: NotesView[] = ["active", "archived", "all"];

export const NOTES_VIEW_LABELS: Record<NotesView, string> = {
  active: "Activas",
  archived: "Archivadas",
  all: "Todas",
};

export interface NotesFilters {
  view: NotesView;
  /** Salto directo a una nota puntual (#1409, paridad con /plans). Si
   *  está seteado, el resto de los filtros queda bloqueado. */
  id: string;
  /** Single-value server-side. Null/empty = sin filtro. */
  priority: PlanPriority | "";
  /** Target dev (admin/manage_devs only). Vacío = self. */
  target_dev_id: string;
  /** Búsqueda substring server-side sobre `body_md` (#1711). */
  q: string;
}

export const EMPTY_FILTERS: NotesFilters = {
  view: "active",
  id: "",
  priority: "",
  target_dev_id: "",
  q: "",
};

/** True si al menos un filtro está aplicado (sin contar view, que es modo). */
export function hasActiveFilters(f: NotesFilters): boolean {
  return f.id !== "" || f.priority !== "" || f.target_dev_id !== ""
    || f.q !== "";
}

/** Status que corresponde a cada view (para mandar al backend).
 *  `"all"` no es un `NoteStatus` del catálogo — el endpoint lo acepta como
 *  literal para no filtrar. */
export function viewToStatus(view: NotesView): NoteStatus | "all" {
  if (view === "archived") return "archived";
  if (view === "all") return "all";
  return "open";
}
