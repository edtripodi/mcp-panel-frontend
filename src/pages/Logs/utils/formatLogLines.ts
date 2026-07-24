import type { LogLineVM } from "../types/logLine";
import { formatLogTimestamp } from "./formatLogTime";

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

/** Las líneas como texto: **timestamp completo y mensaje**, nada más.
 *
 *  Es lo que se pega en un ticket o en un chat, y por eso no sigue a las
 *  columnas visibles del terminal (que hasta el #2250 sí seguía): nivel,
 *  fuente y logger son ruido cuando lo que estás mostrando es *qué pasó y
 *  cuándo*. Lo que se pierde no se pierde: `Ctrl+Shift+C` copia el registro
 *  crudo del server con todos los campos.
 *
 *  El timestamp va **completo y en ART** (`dd/mm/yyyy HH:mm:ss.SSS`), aunque
 *  el feed muestre hora y fecha en columnas separadas: una línea pegada sin
 *  fecha no se puede ubicar, y la hora que quien copia tiene en la cabeza es
 *  la que estaba mirando. */
export function formatLogLinesAsText(lines: readonly LogLineVM[]): string {
  return lines
    .map((l) => `${formatLogTimestamp(l.ts)} ${l.msg}`)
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
