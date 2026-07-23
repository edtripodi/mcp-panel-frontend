import type { LogEnvFilter } from "../../../api/types";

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

/** Presets del rango temporal. `custom` habilita `since`/`until` explícitos. */
export type LogsRangePreset = "15m" | "1h" | "6h" | "24h" | "7d" | "custom";

export const LOGS_RANGE_PRESETS: readonly LogsRangePreset[] = [
  "15m",
  "1h",
  "6h",
  "24h",
  "7d",
  "custom",
];

export const LOGS_RANGE_LABELS: Record<LogsRangePreset, string> = {
  "15m": "15 min",
  "1h": "1 hora",
  "6h": "6 horas",
  "24h": "24 horas",
  "7d": "7 días",
  custom: "Personalizado",
};

/** Ventana en ms de cada preset relativo. `custom` no tiene ventana fija. */
export const LOGS_RANGE_WINDOW_MS: Record<
  Exclude<LogsRangePreset, "custom">,
  number
> = {
  "15m": 15 * 60_000,
  "1h": 60 * 60_000,
  "6h": 6 * 60 * 60_000,
  "24h": 24 * 60 * 60_000,
  "7d": 7 * 24 * 60 * 60_000,
};

/** View-mode de la consola: no son filtros del contrato y por eso viven
 *  fuera de `hasActiveLogsFilters` — sobreviven a "Limpiar filtros", igual
 *  que el `?group=` de los listados de planes. */
export interface LogsViewState {
  preset: LogsRangePreset;
  /** Enganchar el WS después del backfill. */
  live: boolean;
  /** Línea abierta en el modal de detalle (key de `logLineKey`). */
  line: string;
}

export const DEFAULT_LOGS_VIEW: LogsViewState = {
  preset: "1h",
  live: true,
  line: "",
};
