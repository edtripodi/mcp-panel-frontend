import type {
  TableColumnSpec, TableColumnVisibility,
} from "../../../lib/tableColumns";

/** Columnas del feed. Las keys son estables: cambiarlas invalida la
 *  preferencia guardada en localStorage. */
export type LogColumnKey =
  | "date"
  | "time"
  | "level"
  | "source"
  | "logger"
  | "container"
  | "stream"
  | "lineno"
  | "msg";

export const LOGS_FEED_TABLE_ID = "logs-feed";

export const LOG_COLUMNS: ReadonlyArray<TableColumnSpec<LogColumnKey>> = [
  { key: "date", label: "Fecha" },
  { key: "time", label: "Hora" },
  { key: "level", label: "Nivel" },
  { key: "source", label: "Fuente" },
  // El logger es un dotted path largo y repetido: sirve para rastrear de
  // dónde sale una línea, no para leer el feed corrido.
  { key: "logger", label: "Logger", defaultVisible: false },
  // Los tres campos que vivían sólo en el modal de detalle. Ahora son
  // columnas apagadas por default: se prenden cuando hacen falta y viajan
  // igual en la copia como JSON. `container` y `stream` **sólo llegan por el
  // tail en vivo** — el histórico no los persiste.
  { key: "container", label: "Container", defaultVisible: false },
  { key: "stream", label: "Stream", defaultVisible: false },
  { key: "lineno", label: "Línea", defaultVisible: false },
  { key: "msg", label: "Mensaje", alwaysVisible: true },
];

/** Rótulo del header del feed. Corto porque manda la celda: la columna de
 *  nivel mide 14px y "Nivel" no entra ni de casualidad. El menú de columnas
 *  sigue mostrando el `label` largo, que es donde se elige a ciegas. */
export const LOG_COLUMN_HEADER: Record<LogColumnKey, string> = {
  date: "día",
  time: "hora",
  level: "l",
  source: "fuente",
  logger: "logger",
  container: "cont.",
  stream: "str",
  lineno: "ln",
  msg: "mensaje",
};

/** Ancho fijo de cada columna, en clases Tailwind. Vive acá porque el header
 *  y las filas son nodos separados —el header queda fuera del scroller para
 *  no scrollear con el contenido— y la única forma de que sigan alineados es
 *  leer el ancho de una sola fuente.
 *
 *  **Los anchos se miden, no se estiman.** Una columna corta hace wrapear el
 *  texto, estira la fila y rompe el `ROW_H` del windowing — pasó con la celda
 *  de hora y sólo se hizo evidente con el volumen del vivo.
 *
 *  Medidos en el browser sobre la fuente real del feed (`ui-monospace`) a
 *  `text-[11px]`, que es la densidad de la consola desde la fase 4 del plan
 *  #2249. Un carácter mide **6.60px** (a `text-xs` medía 7.20px):
 *
 *  | Contenido | Medido | Celda |
 *  |---|---|---|
 *  | `23:59:59` semibold + `.999` | 79.23px | 84px |
 *  | `23/07` | 33.02px | 38px |
 *  | letra de nivel (`W`) | 6.61px | 14px |
 *  | `stderr` | 39.61px | 44px |
 *  | `99999` | 33.02px | 36px |
 *
 *  `source`, `logger` y `container` no entran enteros por diseño (un
 *  `manager_productos/celery_worker` mide 204px): truncan, y el valor
 *  completo está en el tooltip de la fuente y en la copia como JSON. */
export const LOG_COLUMN_PX: Record<Exclude<LogColumnKey, "msg">, number> = {
  date: 38,
  time: 84,
  level: 14,
  source: 150,
  logger: 150,
  container: 150,
  stream: 44,
  lineno: 36,
};

/** El ancho de una celda al zoom del terminal. Los anchos base están medidos
 *  a `text-[11px]`; para una fuente monoespaciada el ancho es lineal con el
 *  tamaño, así que escalar por el factor del nivel es exacto y no una
 *  estimación (ver `utils/feedZoom.ts`). */
export function logColumnWidth(
  key: Exclude<LogColumnKey, "msg">,
  scale: number,
): number {
  return Math.ceil(LOG_COLUMN_PX[key] * scale);
}

/** Ancho de terminal a partir del cual cada columna entra. Las que no están
 *  acá (`time`, `level`, `msg`) entran siempre: sin hora, nivel y mensaje no
 *  hay feed.
 *
 *  Los cortes salen de la cuenta de la fila: con `time` (84) + `level` (14) +
 *  padding y gaps (~24) un terminal de 520px todavía le deja ~250px al
 *  mensaje después de sumar la fuente; abajo de eso el mensaje queda en la
 *  mitad de una línea de log y la columna deja de pagar lo que ocupa. */
const LOG_COLUMN_MIN_PANE_WIDTH: Partial<Record<LogColumnKey, number>> = {
  source: 520,
  date: 860,
  logger: 860,
  container: 860,
  stream: 860,
  lineno: 860,
};

/** Recorta las columnas que no entran en el ancho disponible.
 *
 *  **El menú define el máximo, el ancho del terminal define qué entra de ese
 *  máximo**: una columna apagada en el menú no aparece nunca; una prendida se
 *  oculta mientras no haya lugar y vuelve sola al ensanchar. Es derivación en
 *  render — no se escribe nada en la preferencia guardada, porque angostar un
 *  terminal no es pedir que la columna deje de interesar.
 *
 *  Devuelve el mismo objeto cuando no recorta nada: es el caso común y así no
 *  invalida los `useMemo` que lo consumen. */
export function columnsForWidth(
  columns: TableColumnVisibility<LogColumnKey>,
  width: number,
): TableColumnVisibility<LogColumnKey> {
  const hidden = (
    Object.entries(LOG_COLUMN_MIN_PANE_WIDTH) as [LogColumnKey, number][]
  ).filter(([key, min]) => columns[key] && width < min);
  if (hidden.length === 0) return columns;
  const out = { ...columns };
  for (const [key] of hidden) out[key] = false;
  return out;
}
