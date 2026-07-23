// Fracciones del layout de la consola. Viven en localStorage y NO en la URL:
// son preferencia de quien mira, no parte de la vista que se comparte —
// mismo criterio que las columnas (decisión #13 del `_VIEW.md`). Un link a
// una línea de ERROR tiene que abrirse igual para todos.
//
// Se persisten FRACCIONES, no píxeles: un valor en px queda mal apenas
// cambia el tamaño de la ventana o se colapsa el sidebar.

const STORAGE_KEY = "mcp-panel:logs:layout";

export interface LogsLayout {
  /** Fracción del alto que se queda el pane **congelado** (el de arriba)
   *  cuando el feed se parte. El vivo se queda con el resto. */
  split: number;
  /** Alturas relativas de los terminales en la vista apilada. Puede tener
   *  otra cantidad de entradas que terminales abiertos: `normalizeRows` la
   *  completa o la recorta al leerla. */
  stackRows: number[];
  /** Fracción del ancho que se queda la columna izquierda en la vista grilla.
   *  Es **una sola para las dos filas**: en un 2x2 las columnas quedan
   *  alineadas, que es lo que hace legible la grilla — dos divisiones
   *  verticales distintas se leen como cuatro paneles sueltos. */
  gridCol: number;
  /** Fracción del alto que se queda la fila de arriba en la vista grilla.
   *  Sólo se usa con 3 o 4 terminales: con 2 van lado a lado. */
  gridRow: number;
}

export const DEFAULT_LOGS_LAYOUT: LogsLayout = {
  split: 0.7,
  stackRows: [],
  gridCol: 0.5,
  gridRow: 0.5,
};

function isFraction(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 && v < 1;
}

/** Parser tolerante: un JSON corrupto o una clave de otra versión cae a los
 *  defaults en vez de romper la página. */
export function readLogsLayout(): LogsLayout {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_LOGS_LAYOUT;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return DEFAULT_LOGS_LAYOUT;
    const rec = parsed as Record<string, unknown>;
    return {
      split: isFraction(rec.split) ? rec.split : DEFAULT_LOGS_LAYOUT.split,
      stackRows:
        Array.isArray(rec.stackRows) && rec.stackRows.every(isFraction)
          ? (rec.stackRows as number[])
          : DEFAULT_LOGS_LAYOUT.stackRows,
      gridCol: isFraction(rec.gridCol) ? rec.gridCol : DEFAULT_LOGS_LAYOUT.gridCol,
      gridRow: isFraction(rec.gridRow) ? rec.gridRow : DEFAULT_LOGS_LAYOUT.gridRow,
    };
  } catch {
    return DEFAULT_LOGS_LAYOUT;
  }
}

export function writeLogsLayout(layout: LogsLayout): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
  } catch {
    // localStorage no disponible / cuota llena → no-op silencioso.
  }
}
