import type { LogLineVM } from "../types/logLine";

/** Una línea del dump. Se usa el `ts` crudo (ISO UTC) y no la hora en ART:
 *  el archivo se cruza con otros logs y con la base, donde todo es UTC. La
 *  consola muestra ART; el export es para máquinas. */
function formatDumpLine(l: LogLineVM): string {
  const where = l.logger
    ? `${l.logger}${l.lineno != null ? `:${l.lineno}` : ""}`
    : "-";
  return `${l.ts} ${l.level} ${l.env}/${l.service}/${l.component} ${where} ${l.msg}`;
}

/** Baja el buffer visible como `.log`. Es lo que se está mirando, filtros
 *  incluidos — no una segunda consulta al server. */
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
