import type { LogEnv, LogEnvFilter, LogLevel } from "../../../api/types";
import { LOG_LEVEL_VALUES } from "../../../api/types";
import { DEFAULT_FEED_ZOOM, type LogsFeedZoom } from "../utils/feedZoom";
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
 *  **Vacía = nada que mostrar**, no "todas". Ver `DEFAULT_LOG_LEVELS`. */
export type SourceSelection = readonly string[];

/** Presets del rango temporal. Los define `SelectorRangoHoras` (el selector
 *  compartido, hermano de `SelectorRangoFechas`) — acá sólo se re-exporta el
 *  alias para no duplicar la tabla de ventanas. */
export type LogsRangePreset = RangoHorasKey;

export const LOGS_RANGE_LABELS = RANGO_HORAS_LABELS;

export const LOGS_RANGE_PRESETS: readonly LogsRangePreset[] =
  OPCIONES_RANGO_HORAS.map((o) => o.id);

/** Todo lo que define QUÉ mira un terminal. **Es entero de cada terminal**,
 *  entorno y ventana incluidos: el caso real es "gotita entero de la última
 *  hora en el 1, sólo los ERROR de boxit_v2 de las últimas 24h en el 2".
 *
 *  `since`/`until` sólo se usan con `preset="custom"`: con un preset relativo
 *  la ventana se calcula contra el ancla del terminal. */
export interface LogsFiltersState {
  env: LogEnvFilter;
  preset: LogsRangePreset;
  /** Tamaño de la letra del feed. No es un filtro, pero es estado **de este
   *  terminal** y viaja con el resto: quien comparte un link de una consola
   *  con cuatro terminales comparte también con qué densidad la armó. */
  textZoom: LogsFeedZoom;
  sources: string[];
  levels: string[];
  logger: string;
  q: string;
  regex: string;
  since: string;
  until: string;
}

/** Niveles marcados cuando nadie eligió nada todavía: **todos menos DEBUG**.
 *  El bus manda DEBUG (el histórico no lo persiste: lo filtra Vector antes,
 *  ver el `EndpointDoc` de `GET /api/management/logs`) y en el stack sandbox
 *  el 99.7% de eso es `daphne.http_protocol` emitiendo una línea por chunk
 *  HTTP — con DEBUG prendido el tail en vivo es ilegible.
 *
 *  Referencia estable de módulo: entra en query keys y en deps de `useMemo`. */
export const DEFAULT_LOG_LEVELS: readonly LogLevel[] = LOG_LEVEL_VALUES.filter(
  (l) => l !== "DEBUG",
);

export const EMPTY_LOGS_FILTERS: LogsFiltersState = {
  env: "sandbox",
  preset: "1h",
  textZoom: DEFAULT_FEED_ZOOM,
  sources: [],
  levels: [...DEFAULT_LOG_LEVELS],
  logger: "",
  q: "",
  regex: "",
  since: "",
  until: "",
};

/** ¿El terminal tiene algo que pedir? **Sin fuentes o sin niveles no se
 *  muestra nada** — ni histórico ni vivo — y el feed explica qué falta elegir.
 *
 *  Es el cambio semántico central del plan #2250: hasta el #2249 una lista
 *  vacía significaba "todas", que es cómodo hasta que abrís cuatro terminales
 *  y tres te muestran el entorno entero porque todavía no los configuraste. */
export function hasSomethingToShow(f: LogsFiltersState): boolean {
  return f.sources.length > 0 && f.levels.length > 0;
}

/** Qué le falta elegir al terminal, en palabras. `null` si no falta nada. */
export function missingSelectionLabel(f: LogsFiltersState): string | null {
  if (f.sources.length === 0 && f.levels.length === 0) {
    return "Elegí contenedores y niveles en la barra de arriba para empezar a ver logs.";
  }
  if (f.sources.length === 0) {
    return "Elegí uno o más contenedores en la barra de arriba: sin fuentes no hay nada que mostrar.";
  }
  return "Ningún nivel marcado. Marcá al menos uno en el menú Nivel para ver líneas.";
}

/** Los filtros que el usuario puede limpiar. El entorno y la ventana no
 *  cuentan: son el encuadre del terminal, no un filtro que se apila. */
export function hasActiveLogsFilters(f: LogsFiltersState): boolean {
  return (
    f.logger !== "" ||
    f.q !== "" ||
    f.regex !== "" ||
    !sameLevels(f.levels, DEFAULT_LOG_LEVELS)
  );
}

function sameLevels(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((l) => set.has(l));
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

/** View-mode del workspace: no son filtros del contrato y por eso viven
 *  fuera de `hasActiveLogsFilters`. Lo que queda acá es lo que **no** puede
 *  ser de un terminal solo: la conexión al bus (una sola para todos) y cómo
 *  se reparten la pantalla. */
export interface LogsViewState {
  /** Enganchar el WS después del backfill. Es del bus, no de un terminal. */
  live: boolean;
  /** Cómo se reparten la pantalla los terminales. `stack` es el default: una
   *  línea de log es ancha, no alta, así que partir el ancho a la mitad es la
   *  operación más cara que se le puede hacer a esta pantalla. */
  layout: LogsLayoutMode;
  /** Terminal maximizado (id, 1-based); 0 = ninguno. */
  zoom: number;
}

export type LogsLayoutMode = "stack" | "grid";

export const LOGS_LAYOUT_MODES = new Set<string>(["stack", "grid"]);

export const DEFAULT_LOGS_VIEW: LogsViewState = {
  live: true,
  layout: "stack",
  zoom: 0,
};

/** Techo de terminales. Cuatro es lo que entra en una pantalla sin que cada
 *  uno deje de ser legible, y es el techo que fija el plan #2249. */
export const MAX_LOGS_PANES = 4;
