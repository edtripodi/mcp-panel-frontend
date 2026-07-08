import type { PlanPriority } from "../../../api/types";
import { PLAN_PRIORITY_VALUES } from "../../../api/types";
import {
  EMPTY_FILTERS, type NotesFilters, type NotesView, viewToStatus,
} from "../types/filters";

// URL ⇄ NotesFilters. Patrón idéntico al de Plans: cada filter en su default
// se omite, view default (active) no va en URL.

function readPositiveInt(raw: string | null): string {
  if (!raw) return "";
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? String(n) : "";
}

function readView(raw: string): NotesView {
  if (raw === "archived") return "archived";
  if (raw === "all") return "all";
  return "active";
}

export function filtersFromUrl(sp: URLSearchParams): NotesFilters {
  const rawPriority = sp.get("priority") ?? "";
  return {
    view: readView(sp.get("view") ?? ""),
    id: readPositiveInt(sp.get("id")),
    priority: PLAN_PRIORITY_VALUES.includes(rawPriority as PlanPriority)
      ? (rawPriority as PlanPriority) : "",
    target_dev_id: sp.get("target_dev_id") ?? "",
    q: sp.get("q") ?? "",
  };
}

export function filtersToUrl(f: NotesFilters): URLSearchParams {
  const sp = new URLSearchParams();
  if (f.view !== "active") sp.set("view", f.view);
  if (f.id) sp.set("id", f.id);
  if (f.priority) sp.set("priority", f.priority);
  if (f.target_dev_id) sp.set("target_dev_id", f.target_dev_id);
  if (f.q) sp.set("q", f.q);
  return sp;
}

/** Args para `GET /api/management/notes`. El endpoint acepta `status`,
 *  `target_dev_id`, `id`, `priority`, `q` y paginación `page`/`page_size`
 *  (offset-based, FR #1636 + FR #1711). Todos componen entre sí. */
export function filtersToServerParams(
  f: NotesFilters,
): Record<string, string | number> {
  const params: Record<string, string | number> = {
    status: viewToStatus(f.view),
  };
  if (f.id) params.id = Number(f.id);
  if (f.target_dev_id) params.target_dev_id = Number(f.target_dev_id);
  if (f.priority) params.priority = f.priority;
  if (f.q) params.q = f.q;
  return params;
}

export { EMPTY_FILTERS };
