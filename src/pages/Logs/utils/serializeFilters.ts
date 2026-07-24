import type {
  LogEnvFilter, ParamsGetBuscarLogs,
} from "../../../api/types";
import {
  calcularRangoHoras,
} from "../../../components/SelectorRangoHoras/utils/rangoHoras";
import {
  EMPTY_LOGS_FILTERS,
  type LogsFiltersState,
  type SourceSelection,
} from "../types/filters";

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
  anchorMs: number,
): LogsRange {
  const relativo = calcularRangoHoras(f.preset, anchorMs);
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

/** Techo de requests paralelos por refresh del histórico, para el workspace
 *  ENTERO. Arriba de esto la selección se colapsa a nivel service, y si aún
 *  sobra se corta avisando en la UI (nunca en silencio). */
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
  /** Techo de este terminal. Con N terminales el presupuesto se reparte —
   *  ver `targetBudget` en `paneState.ts`. */
  maxTargets: number = MAX_LOGS_QUERY_TARGETS,
): LogsQueryPlan {
  // **Sin selección no se pide nada.** Desde el #2250 una lista vacía
  // significa "todavía no elegiste", no "todo el entorno": el consumidor
  // apaga la query y el feed explica qué falta.
  if (selection.length === 0) {
    return { targets: [], collapsedToServices: false, droppedTargets: 0 };
  }

  const parsed = selection
    .map(parseLogKey)
    .filter((p): p is ParsedLogKey => p !== null);

  // Con el comodín de entorno el filtro por service no aporta nada: una sola
  // query trae todo el entorno.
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

  if (targets.length <= maxTargets) {
    return { targets, collapsedToServices: false, droppedTargets: 0 };
  }

  const services = Array.from(new Set(targets.map((t) => t.service ?? "")));
  const collapsed = services.map((service) => ({ service }));
  return {
    targets: collapsed.slice(0, maxTargets),
    collapsedToServices: true,
    droppedTargets: Math.max(0, collapsed.length - maxTargets),
  };
}

/** Params de `GET /api/management/logs` para UN target. Todo el filtrado del
 *  histórico es server-side.
 *
 *  Los niveles viajan **siempre** que haya alguno marcado, DEBUG incluido si
 *  el usuario lo marcó: el `EndpointDoc` dice que Vector filtra DEBUG antes
 *  de persistir, así que hoy es no-op, pero mandarlo deja el día que el
 *  server lo persista sin nada que cambiar acá. Sin niveles marcados no se
 *  llama a esta función — el terminal no pide nada. */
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
