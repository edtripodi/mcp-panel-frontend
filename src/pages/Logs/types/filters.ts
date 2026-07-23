import type { LogEnv, LogEnvFilter } from "../../../api/types";
import {
  OPCIONES_RANGO_HORAS,
  RANGO_HORAS_LABELS,
  type RangoHorasKey,
} from "../../../components/SelectorRangoHoras/utils/rangoHoras";

/** Selección del árbol de fuentes: lista de `log_key` (un componente) y/o
 *  `log_key_pattern` (un slug entero) tal cual vienen de `/logs/sources`, más
 *  el comodín de entorno `logs.<env>.*.*`. Nunca se concatena un topic en el
 *  cliente — los keys puntuales salen del catálogo.
 *
 *  Vacía = "todas las fuentes del entorno filtrado". */
export type SourceSelection = readonly string[];

/** Filtros que viajan al histórico (`GET /api/management/logs`). Todos
 *  server-side. `since`/`until` sólo se usan con `preset="custom"`: con un
 *  preset relativo la ventana se calcula contra el ancla del panel. */
export interface LogsFiltersState {
  env: LogEnvFilter;
  sources: string[];
  levels: string[];
  logger: string;
  q: string;
  regex: string;
  since: string;
  until: string;
}

export const EMPTY_LOGS_FILTERS: LogsFiltersState = {
  env: "sandbox",
  sources: [],
  levels: [],
  logger: "",
  q: "",
  regex: "",
  since: "",
  until: "",
};

export function hasActiveLogsFilters(f: LogsFiltersState): boolean {
  return (
    f.env !== EMPTY_LOGS_FILTERS.env ||
    f.sources.length > 0 ||
    f.levels.length > 0 ||
    f.logger !== "" ||
    f.q !== "" ||
    f.regex !== "" ||
    f.since !== "" ||
    f.until !== ""
  );
}

const BOTH_ENVS: readonly LogEnv[] = ["sandbox", "prod"];
const SANDBOX_ONLY: readonly LogEnv[] = ["sandbox"];
const PROD_ONLY: readonly LogEnv[] = ["prod"];

/** Entornos concretos que abarca el filtro. Las tres respuestas son
 *  constantes de módulo a propósito: el resultado entra en deps de `useMemo`
 *  y en query keys, y un array nuevo por llamada invalidaría las dos. */
export function envsForFilter(env: LogEnvFilter): readonly LogEnv[] {
  if (env === "all") return BOTH_ENVS;
  return env === "prod" ? PROD_ONLY : SANDBOX_ONLY;
}

/** Presets del rango temporal. Los define `SelectorRangoHoras` (el selector
 *  compartido, hermano de `SelectorRangoFechas`) — acá sólo se re-exporta el
 *  alias para no duplicar la tabla de ventanas. */
export type LogsRangePreset = RangoHorasKey;

export const LOGS_RANGE_LABELS = RANGO_HORAS_LABELS;

export const LOGS_RANGE_PRESETS: readonly LogsRangePreset[] =
  OPCIONES_RANGO_HORAS.map((o) => o.id);

/** View-mode de la consola: no son filtros del contrato y por eso viven
 *  fuera de `hasActiveLogsFilters` — sobreviven a "Limpiar filtros", igual
 *  que el `?group=` de los listados de planes. */
export interface LogsViewState {
  preset: LogsRangePreset;
  /** Enganchar el WS después del backfill. */
  live: boolean;
  /** Columna de filtros + árbol desplegada. Plegada deja un rail de 48px y
   *  le devuelve ~300px de ancho al mensaje. */
  tree: boolean;
}

export const DEFAULT_LOGS_VIEW: LogsViewState = {
  preset: "1h",
  live: true,
  tree: true,
};
