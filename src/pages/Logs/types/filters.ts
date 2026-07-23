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

/** Lo que es de CADA terminal. El caso real es "gotita entero en el 1, sólo
 *  los ERROR de boxit_v2 en el 2". */
export interface LogsPaneFilters {
  sources: string[];
  levels: string[];
  logger: string;
  q: string;
  regex: string;
}

export const EMPTY_PANE_FILTERS: LogsPaneFilters = {
  sources: [],
  levels: [],
  logger: "",
  q: "",
  regex: "",
};

/** Lo que es del workspace entero. `env` particiona topics y fuentes en el
 *  contrato — tener cuatro entornos abiertos no significa nada — y la ventana
 *  define el ancla del histórico: cuatro anclas distintas serían
 *  incomprensibles. (Decisión #1 del plan #2249.) */
export interface LogsGlobalFilters {
  env: LogEnvFilter;
  since: string;
  until: string;
}

export const EMPTY_GLOBAL_FILTERS: LogsGlobalFilters = {
  env: "sandbox",
  since: "",
  until: "",
};

/** Global ⊕ terminal. Es lo que consumen el histórico
 *  (`filtersToServerParams`), el filtro del vivo (`matchesLiveFilters`) y el
 *  bloque de filtros de la UI: ninguno de los tres necesita saber que el
 *  estado está partido en dos. */
export function effectiveFilters(
  global: LogsGlobalFilters,
  pane: LogsPaneFilters,
): LogsFiltersState {
  return { ...global, ...pane };
}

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
  /** Cómo se reparten la pantalla los terminales. `stack` es el default: una
   *  línea de log es ancha, no alta, así que partir el ancho a la mitad es la
   *  operación más cara que se le puede hacer a esta pantalla. */
  layout: LogsLayoutMode;
  /** Terminal que editan el árbol y los filtros (id, 1-based). */
  focus: number;
  /** Terminal maximizado (id, 1-based); 0 = ninguno. */
  zoom: number;
  /** Incluir DEBUG cuando no hay niveles elegidos a mano. Es view-mode y no
   *  filtro: vive fuera de `hasActiveLogsFilters` — "Limpiar filtros" no lo
   *  reactiva — y **no ensucia el `?level=`**, así que un deep-link con
   *  niveles explícitos sigue significando exactamente lo mismo que antes.
   *  Ver `effectiveLevels`. */
  debug: boolean;
}

export type LogsLayoutMode = "stack" | "grid";

export const LOGS_LAYOUT_MODES = new Set<string>(["stack", "grid"]);

export const DEFAULT_LOGS_VIEW: LogsViewState = {
  preset: "1h",
  live: true,
  tree: true,
  layout: "stack",
  focus: 1,
  zoom: 0,
  debug: false,
};

/** Techo de terminales. Cuatro es lo que entra en una pantalla sin que cada
 *  uno deje de ser legible, y es el techo que fija el plan #2249. */
export const MAX_LOGS_PANES = 4;
