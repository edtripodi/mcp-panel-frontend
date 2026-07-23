import type { TableColumnSpec } from "../../../lib/tableColumns";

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

/** Ancho fijo de cada columna, en clases Tailwind. Vive acá porque el header
 *  y las filas son nodos separados —el header queda fuera del scroller para
 *  no scrollear con el contenido— y la única forma de que sigan alineados es
 *  leer el ancho de una sola fuente.
 *
 *  Los anchos se miden, no se estiman: a `text-xs` de `ui-monospace` cada
 *  carácter mide ~7.2px, y una columna corta hace wrapear el texto, estira la
 *  fila y rompe el `ROW_H` del windowing. `HH:mm:ss.SSS` son 12 caracteres
 *  (~86.4px) y va en semibold, así que la celda de hora lleva aire de sobra. */
export const LOG_COLUMN_WIDTH: Record<Exclude<LogColumnKey, "msg">, string> = {
  date: "w-[46px]",
  time: "w-[96px]",
  level: "w-[68px]",
  source: "w-[150px]",
  logger: "w-[150px]",
  // `container` es el nombre largo del docker (`sbx-gotita-celery-1`): 22
  // caracteres a ~7.2px son ~158px, más aire para el truncado.
  container: "w-[170px]",
  // `stdout` / `stderr`: 6 caracteres, 44px con aire.
  stream: "w-[48px]",
  // 5 dígitos alcanzan para cualquier fuente que tengamos.
  lineno: "w-[40px]",
};
