// Persistencia de la "vista por defecto" (tab pinneada) de los segmented
// controls de Plans y Bugs. Cada sección guarda su pin por separado en
// localStorage, así pinnear en Bugs no afecta a Plans y viceversa.
// Mismo patrón que `lib/tableColumns.ts` (column visibility por tableId).

import type { PlansView } from "../types/filters";

const STORAGE_PREFIX = "mcp-panel:pinned-view:";

const VALID_VIEWS: ReadonlySet<PlansView> = new Set<PlansView>([
  "all", "active", "finalized", "awaiting_human",
  "mine_urgent", "mine_overdue",
]);

/** Lee la tab pinneada de una sección ("plans" | "bugs"). `null` si no hay
 *  pin guardado o el valor en storage es inválido. */
export function readPinnedView(sectionId: string): PlansView | null {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + sectionId);
    if (raw && VALID_VIEWS.has(raw as PlansView)) return raw as PlansView;
    return null;
  } catch {
    return null;
  }
}

/** Guarda (o limpia, con `null`) la tab pinneada de una sección. */
export function writePinnedView(
  sectionId: string,
  view: PlansView | null,
): void {
  try {
    if (view === null) localStorage.removeItem(STORAGE_PREFIX + sectionId);
    else localStorage.setItem(STORAGE_PREFIX + sectionId, view);
  } catch {
    // localStorage no disponible / cuota llena → no-op silencioso.
  }
}
