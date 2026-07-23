import type {
  LogEnvFilter, ParamsGetBuscarLogs,
} from "../../../api/types";
import {
  calcularRangoHoras,
} from "../../../components/SelectorRangoHoras/utils/rangoHoras";
import {
  DEFAULT_LOGS_VIEW,
  EMPTY_LOGS_FILTERS,
  LOGS_RANGE_PRESETS,
  type LogsFiltersState,
  type LogsRangePreset,
  type LogsViewState,
  type SourceSelection,
} from "../types/filters";

const ENV_VALUES: readonly string[] = ["sandbox", "prod", "all"];

function csv(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function filtersFromUrl(sp: URLSearchParams): LogsFiltersState {
  const rawEnv = sp.get("env") ?? "";
  return {
    env: ENV_VALUES.includes(rawEnv)
      ? (rawEnv as LogEnvFilter)
      : EMPTY_LOGS_FILTERS.env,
    sources: csv(sp.get("src") ?? ""),
    levels: csv(sp.get("level") ?? "").map((l) => l.toUpperCase()),
    logger: sp.get("logger") ?? "",
    q: sp.get("q") ?? "",
    regex: sp.get("regex") ?? "",
    since: sp.get("since") ?? "",
    until: sp.get("until") ?? "",
  };
}

export function viewFromUrl(sp: URLSearchParams): LogsViewState {
  const rawPreset = sp.get("preset") ?? "";
  const live = sp.get("live");
  const tree = sp.get("tree");
  return {
    preset: LOGS_RANGE_PRESETS.includes(rawPreset as LogsRangePreset)
      ? (rawPreset as LogsRangePreset)
      : DEFAULT_LOGS_VIEW.preset,
    live: live == null ? DEFAULT_LOGS_VIEW.live : live === "1",
    tree: tree == null ? DEFAULT_LOGS_VIEW.tree : tree === "1",
  };
}

/** Único escritor de la URL de `/logs`. Toma filtros **y** view-mode juntos
 *  a propósito: `filtersToUrl` construye un `URLSearchParams` nuevo, así que
 *  si el view-mode no entrara por parámetro, "Limpiar filtros" se llevaría
 *  puesto el preset y el live. */
export function filtersToUrl(
  f: LogsFiltersState,
  view: LogsViewState,
): URLSearchParams {
  const sp = new URLSearchParams();
  // El env NUNCA es implícito: el server asume `sandbox` si falta y un link
  // compartido tiene que reproducir exactamente lo que veía quien lo mandó.
  sp.set("env", f.env);
  if (f.sources.length > 0) sp.set("src", f.sources.join(","));
  if (f.levels.length > 0) sp.set("level", f.levels.join(","));
  if (f.logger) sp.set("logger", f.logger);
  if (f.q) sp.set("q", f.q);
  if (f.regex) sp.set("regex", f.regex);
  if (f.since) sp.set("since", f.since);
  if (f.until) sp.set("until", f.until);
  if (view.preset !== DEFAULT_LOGS_VIEW.preset) sp.set("preset", view.preset);
  if (view.live !== DEFAULT_LOGS_VIEW.live) sp.set("live", view.live ? "1" : "0");
  if (view.tree !== DEFAULT_LOGS_VIEW.tree) sp.set("tree", view.tree ? "1" : "0");
  return sp;
}

// ---- Rango temporal ------------------------------------------------------

export interface LogsRange {
  since?: string;
  until?: string;
}

/** Ventana del histórico. Con preset relativo se calcula contra `anchorMs`
 *  — el instante en que la consola se montó o se recargó — y no contra
 *  `Date.now()` de cada render: el `since` es parte de la query key, así que
 *  un valor que cambia solo dispararía refetch infinito. Además es la
 *  semántica correcta de una consola: el backfill cubre "la última hora
 *  hasta que abrí", y de ahí en adelante manda el live tail. */
export function resolveLogsRange(
  f: LogsFiltersState,
  /** Sólo el preset: los consumidores que muestrean el catálogo no tienen
   *  (ni necesitan) un `LogsViewState` entero. */
  view: Pick<LogsViewState, "preset">,
  anchorMs: number,
): LogsRange {
  const relativo = calcularRangoHoras(view.preset, anchorMs);
  if (!relativo) {
    return {
      since: f.since || undefined,
      until: f.until || undefined,
    };
  }
  return { since: relativo.desde, until: relativo.hasta || undefined };
}

// ---- Selección → params del histórico ------------------------------------

/** Un `log_key` desarmado. `slug`/`component` valen `*` cuando el key es un
 *  patrón (`logs.sandbox.gotita.*`, `logs.sandbox.*.*`). */
export interface ParsedLogKey {
  env: string;
  slug: string;
  component: string;
}

export function parseLogKey(key: string): ParsedLogKey | null {
  const parts = key.split(".");
  if (parts.length !== 4 || parts[0] !== "logs") return null;
  return { env: parts[1], slug: parts[2], component: parts[3] };
}

/** Un target = una llamada al histórico. El endpoint acepta UN `service` y
 *  UN `component` (a diferencia de `level`, que sí es csv), así que una
 *  selección de N fuentes se resuelve con N requests filtrados server-side y
 *  un merge en el cliente — no filtrando en el cliente. */
export interface LogsQueryTarget {
  service?: string;
  component?: string;
}

/** Techo de requests paralelos por refresh del histórico. Arriba de esto la
 *  selección se colapsa a nivel service, y si aún sobra se corta avisando en
 *  la UI (nunca en silencio). */
export const MAX_LOGS_QUERY_TARGETS = 12;

export interface LogsQueryPlan {
  targets: LogsQueryTarget[];
  /** Se perdió granularidad de componente para entrar en el techo. */
  collapsedToServices: boolean;
  /** Fuentes seleccionadas que quedaron afuera del corte. */
  droppedTargets: number;
}

export function selectionToQueryPlan(
  selection: SourceSelection,
): LogsQueryPlan {
  const parsed = selection
    .map(parseLogKey)
    .filter((p): p is ParsedLogKey => p !== null);

  // Sin selección, o con el comodín de entorno, el filtro por service no
  // aporta nada: una sola query trae todo el entorno.
  if (parsed.length === 0 || parsed.some((p) => p.slug === "*")) {
    return { targets: [{}], collapsedToServices: false, droppedTargets: 0 };
  }

  const wholeServices = new Set(
    parsed.filter((p) => p.component === "*").map((p) => p.slug),
  );
  const targets: LogsQueryTarget[] = [
    ...Array.from(wholeServices).map((service) => ({ service })),
    ...parsed
      .filter((p) => p.component !== "*" && !wholeServices.has(p.slug))
      .map((p) => ({ service: p.slug, component: p.component })),
  ];

  if (targets.length <= MAX_LOGS_QUERY_TARGETS) {
    return { targets, collapsedToServices: false, droppedTargets: 0 };
  }

  const services = Array.from(new Set(targets.map((t) => t.service ?? "")));
  const collapsed = services.map((service) => ({ service }));
  return {
    targets: collapsed.slice(0, MAX_LOGS_QUERY_TARGETS),
    collapsedToServices: true,
    droppedTargets: Math.max(0, collapsed.length - MAX_LOGS_QUERY_TARGETS),
  };
}

/** Params de `GET /api/management/logs` para UN target. Todo el filtrado del
 *  histórico es server-side. */
export function filtersToServerParams(
  f: LogsFiltersState,
  target: LogsQueryTarget,
  range: LogsRange,
  limit: number,
): ParamsGetBuscarLogs {
  const params: ParamsGetBuscarLogs = { env: f.env, limit };
  if (target.service) params.service = target.service;
  if (target.component) params.component = target.component;
  if (f.logger) params.logger = f.logger;
  if (f.levels.length > 0) params.level = f.levels.join(",");
  if (range.since) params.since = range.since;
  if (range.until) params.until = range.until;
  if (f.q) params.q = f.q;
  if (f.regex) params.regex = f.regex;
  return params;
}

/** Params para muestrear el catálogo de loggers de las fuentes elegidas.
 *
 *  Deliberadamente **no** manda `logger`, `level`, `q` ni `regex`: el
 *  desplegable tiene que ofrecer todos los loggers de la ventana, no sólo los
 *  que sobreviven al filtro actual (si no, elegir uno colapsaría la lista a
 *  ese mismo). El MCP no expone un endpoint de loggers — `/logs/sources` sólo
 *  llega hasta `(env, kind, slug, component)` — así que la lista se deriva de
 *  una muestra de líneas. */
export function filtersToCatalogParams(
  f: LogsFiltersState,
  target: LogsQueryTarget,
  range: LogsRange,
  limit: number,
): ParamsGetBuscarLogs {
  const params: ParamsGetBuscarLogs = { env: f.env, limit };
  if (target.service) params.service = target.service;
  if (target.component) params.component = target.component;
  if (range.since) params.since = range.since;
  if (range.until) params.until = range.until;
  return params;
}

export { EMPTY_LOGS_FILTERS };
