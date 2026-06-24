// Infra reutilizable para "mostrar/ocultar columnas" en tablas del panel.
// Cada tabla declara su set de columnas y un tableId estable; la preferencia
// del usuario se guarda en localStorage por tableId, así Plans y Bugs (que
// comparten la misma tabla pero son contextos distintos) tienen sus propios
// settings.

export interface TableColumnSpec<K extends string> {
  /** Clave estable. NO debe cambiar entre versiones (rompería localStorage). */
  key: K;
  /** Etiqueta del header y del switch en el menú. */
  label: string;
  /** Visibilidad inicial cuando no hay nada en storage. Default true. */
  defaultVisible?: boolean;
  /** No se puede ocultar (no aparece en el menú). Útil para columna de id,
   *  título principal o columna de acciones. */
  alwaysVisible?: boolean;
}

export type TableColumnVisibility<K extends string> = Record<K, boolean>;

const STORAGE_PREFIX = "mcp-panel:cols:";

function isBooleanRecord(obj: unknown): obj is Record<string, boolean> {
  if (!obj || typeof obj !== "object") return false;
  return Object.values(obj as Record<string, unknown>).every(
    (v) => typeof v === "boolean",
  );
}

export function buildDefaultVisibility<K extends string>(
  columns: ReadonlyArray<TableColumnSpec<K>>,
): TableColumnVisibility<K> {
  const out = {} as TableColumnVisibility<K>;
  for (const c of columns) {
    out[c.key] = c.alwaysVisible ? true : (c.defaultVisible ?? true);
  }
  return out;
}

/** Lee la preferencia guardada, mergeando con defaults para que nuevas
 *  columnas (agregadas después de que el user fijó preferencia) aparezcan
 *  con su default. `alwaysVisible` ignora storage. */
export function getStoredVisibility<K extends string>(
  tableId: string,
  columns: ReadonlyArray<TableColumnSpec<K>>,
): TableColumnVisibility<K> {
  const defaults = buildDefaultVisibility(columns);
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + tableId);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as unknown;
    if (!isBooleanRecord(parsed)) return defaults;
    const merged = { ...defaults };
    for (const c of columns) {
      if (c.alwaysVisible) continue;
      if (typeof parsed[c.key] === "boolean") {
        merged[c.key] = parsed[c.key];
      }
    }
    return merged;
  } catch {
    return defaults;
  }
}

export function setStoredVisibility<K extends string>(
  tableId: string,
  visibility: TableColumnVisibility<K>,
): void {
  try {
    localStorage.setItem(STORAGE_PREFIX + tableId, JSON.stringify(visibility));
  } catch {
    // localStorage no disponible / cuota llena → no-op silencioso.
  }
}
