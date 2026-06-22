import type { NoteStatus, PlanPriority } from "../../../api/types";

/** Vista activa: separa visualmente las notas open de las archived.
 *  Mapea directamente a `?status=` del endpoint. */
export type NotesView = "active" | "archived";

export interface NotesFilters {
  view: NotesView;
  /** Single-value server-side. Null/empty = sin filtro. */
  priority: PlanPriority | "";
  /** Target dev (admin/manage_devs only). Vacío = self. */
  target_dev_id: string;
  /** Búsqueda client-side por body. */
  q: string;
}

export const EMPTY_FILTERS: NotesFilters = {
  view: "active",
  priority: "",
  target_dev_id: "",
  q: "",
};

/** True si al menos un filtro está aplicado (sin contar view, que es modo). */
export function hasActiveFilters(f: NotesFilters): boolean {
  return f.priority !== "" || f.target_dev_id !== "" || f.q !== "";
}

/** Status que corresponde a cada view (para mandar al backend). */
export function viewToStatus(view: NotesView): NoteStatus {
  return view === "archived" ? "archived" : "open";
}
