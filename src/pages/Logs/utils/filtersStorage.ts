import {
  EMPTY_LOGS_FILTERS, MAX_LOGS_PANES, type LogsFiltersState,
} from "../types/filters";

// Los filtros de cada terminal, guardados entre sesiones.
//
// **Convive con la URL, no la reemplaza.** La URL sigue siendo la fuente de
// verdad y lo que se comparte; el storage es la respuesta a "abrí /logs y
// tuve que volver a armar los cuatro terminales". Sólo se usa como **semilla
// cuando la URL no trae ningún parámetro de terminal**: un deep-link siempre
// gana, porque quien manda un link espera que el otro vea eso y no lo último
// que él mismo estuvo mirando.
//
// Se guarda el estado de terminal completo (entorno, ventana, fuentes,
// niveles, logger, búsqueda y zoom) porque es exactamente lo que cuesta
// rearmar a mano.

const STORAGE_KEY = "mcp-panel:logs:panes";

function isFilters(v: unknown): v is LogsFiltersState {
  if (!v || typeof v !== "object") return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r.env === "string" &&
    typeof r.preset === "string" &&
    Array.isArray(r.sources) &&
    Array.isArray(r.levels)
  );
}

/** Parser tolerante: un JSON corrupto, de otra versión o con más terminales
 *  que el techo actual cae a `null` en vez de romper la página. */
export function readLogsPanes(): LogsFiltersState[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    const panes = parsed
      .slice(0, MAX_LOGS_PANES)
      .filter(isFilters)
      // Mergear sobre los defaults: si mañana se agrega un campo al estado
      // del terminal, lo guardado sigue sirviendo en vez de quedar inválido.
      .map((p) => ({ ...EMPTY_LOGS_FILTERS, ...p }));
    return panes.length > 0 ? panes : null;
  } catch {
    return null;
  }
}

export function writeLogsPanes(panes: readonly LogsFiltersState[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(panes));
  } catch {
    // localStorage no disponible / cuota llena → no-op silencioso.
  }
}
