import type { LogLineVM } from "../types/logLine";
import { formatDumpLine } from "./formatLogLines";

/** Baja el buffer visible como `.log`. Es lo que se está mirando, filtros
 *  incluidos — no una segunda consulta al server.
 *
 *  El formateo de la línea vive en `formatLogLines.ts`, compartido con la
 *  copia al portapapeles: el archivo exportado y el pegado en un ticket
 *  describen la misma línea. */
export function downloadLogs(
  lines: readonly LogLineVM[],
  context: string,
): void {
  const header = [
    `# ${lines.length} líneas exportadas desde el panel MCP`,
    `# contexto: ${context}`,
    `# timestamps en UTC (la consola los muestra en horario de Argentina)`,
    "",
  ].join("\n");
  const body = lines.map(formatDumpLine).join("\n");

  const blob = new Blob([`${header}${body}\n`], {
    type: "text/plain;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `logs-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "")}.log`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
