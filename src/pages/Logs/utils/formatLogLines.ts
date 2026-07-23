import type { TableColumnVisibility } from "../../../lib/tableColumns";
import type { LogLineVM } from "../types/logLine";
import { formatLogTimestamp } from "./formatLogTime";
import type { LogColumnKey } from "./logColumns";

// Formateo compartido por la copia al portapapeles y el dump `.log`. Vive
// separado de los dos consumidores para que no se separen: un archivo
// exportado y un pegado en un ticket describen la misma línea.

/** Saca los campos que agrega el cliente (`id`, `origin`) para que el JSON
 *  copiado sea el registro **tal cual lo devolvió el server**. Rescatado de
 *  `LogLineModal` antes de darlo de baja. */
export function stripViewFields(line: LogLineVM): Record<string, unknown> {
  const { id: _id, origin: _origin, ...rest } = line;
  return rest;
}

/** Una línea del dump `.log`. Timestamp **crudo** (ISO UTC), no la hora en
 *  ART: el archivo se cruza con otros logs y con la base, donde todo es
 *  UTC. La consola muestra ART; el export es para máquinas. */
export function formatDumpLine(l: LogLineVM): string {
  const where = l.logger
    ? `${l.logger}${l.lineno != null ? `:${l.lineno}` : ""}`
    : "-";
  return `${l.ts} ${l.level} ${l.env}/${l.service}/${l.component} ${where} ${l.msg}`;
}

/** Las líneas como texto, **con las columnas visibles del terminal**: se
 *  copia lo que se ve.
 *
 *  Dos decisiones que conviene tener a la vista:
 *
 *  - El timestamp va **completo y en ART** (`dd/mm/yyyy HH:mm:ss.SSS`),
 *    aunque el feed muestre sólo la hora y la fecha en columnas separadas.
 *    Una línea pegada en un ticket sin fecha no se puede ubicar, y la hora
 *    que el que copia tiene en la cabeza es la que estaba mirando. Las
 *    columnas `Fecha` y `Hora` colapsan las dos en él.
 *  - El fallback de un campo vacío es `-` y no una frase: acá el destino es
 *    un ticket o un `grep`, no la UI. */
export function formatLogLinesAsText(
  lines: readonly LogLineVM[],
  columns: TableColumnVisibility<LogColumnKey>,
): string {
  const on = (key: LogColumnKey) => columns[key] !== false;
  return lines
    .map((l) => {
      const parts: string[] = [formatLogTimestamp(l.ts)];
      if (on("level")) parts.push(l.level.toUpperCase());
      if (on("source")) parts.push(`${l.service}/${l.component}`);
      if (on("logger")) parts.push(l.logger || "-");
      if (on("container")) parts.push(l.container_name || "-");
      if (on("stream")) parts.push(l.stream || "-");
      if (on("lineno")) parts.push(l.lineno != null ? String(l.lineno) : "-");
      parts.push(l.msg);
      return parts.join(" ");
    })
    .join("\n");
}

/** Las líneas como JSON, tal cual las devolvió el server. Es el canal por el
 *  que sobreviven los campos que ya no tienen columna prendida. */
export function formatLogLinesAsJson(lines: readonly LogLineVM[]): string {
  try {
    return JSON.stringify(lines.map(stripViewFields), null, 2);
  } catch {
    return "";
  }
}
