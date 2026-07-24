// Fracciones del layout del multiplexor de sprints. Viven en localStorage y
// NO en la URL: son preferencia de quien mira, no parte de la vista que se
// comparte. Un link a un pane específico tiene que abrirse igual para todos.
//
// Se persisten FRACCIONES, no píxeles: un valor en px queda mal apenas cambia
// el tamaño de la ventana o se colapsa el sidebar.

const STORAGE_KEY = "mcp-panel:sprints:layout";

export interface SprintsLayout {
  /** Fracción del ancho que se queda la columna izquierda en grilla. Es una
   *  sola para las dos filas: en un 2x2 las columnas quedan alineadas. */
  gridCol: number;
  /** Fracción del alto que se queda la fila de arriba en grilla. Sólo aplica
   *  con 3 o 4 panes. */
  gridRow: number;
}

export const DEFAULT_SPRINTS_LAYOUT: SprintsLayout = {
  gridCol: 0.5,
  gridRow: 0.5,
};

function isFraction(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 && v < 1;
}

export function readSprintsLayout(): SprintsLayout {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SPRINTS_LAYOUT;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return DEFAULT_SPRINTS_LAYOUT;
    const rec = parsed as Record<string, unknown>;
    return {
      gridCol: isFraction(rec.gridCol)
        ? rec.gridCol : DEFAULT_SPRINTS_LAYOUT.gridCol,
      gridRow: isFraction(rec.gridRow)
        ? rec.gridRow : DEFAULT_SPRINTS_LAYOUT.gridRow,
    };
  } catch {
    return DEFAULT_SPRINTS_LAYOUT;
  }
}

export function writeSprintsLayout(layout: SprintsLayout): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
  } catch {
    // localStorage no disponible / cuota llena → no-op silencioso.
  }
}
