import { Chip } from "@heroui/chip";
import {
  Activity, Clock, Cpu, FolderTree, Server,
} from "lucide-react";
import type { FeatureJobWorker } from "../../../../../api/types";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";
import { formatShortDuration } from "../../../utils/jobTiming";

/** Umbral para el chip "Trabado?": si el server no reportó heartbeat en los
 *  últimos 10 min, marcar visualmente. Usa `heartbeat_at` del BE (ISO UTC) —
 *  acepta el drift de reloj cliente/server como aceptable en el orden de
 *  minutos (el chip es un hint, no una alerta hard). */
const STUCK_THRESHOLD_MS = 10 * 60 * 1000;

export interface WorkerStatusBlockProps {
  worker: FeatureJobWorker;
}

/** Runtime del feature worker corriendo — restaura el bloque que originalmente
 *  vivía en `SandboxAuditDetailPanel.tsx` (removido en refactor del sandbox
 *  de 2026-07). Integra el FR MCP #1868 (base) + el plan #2060 (log_tail +
 *  chip Trabado). El polling del payload lo maneja el shell del FeatureJobDetail
 *  vía `refetchInterval` condicional al `worker != null`. */
export function WorkerStatusBlock({ worker }: WorkerStatusBlockProps) {
  const isStuck = worker.heartbeat_at
    ? Date.now() - Date.parse(worker.heartbeat_at) > STUCK_THRESHOLD_MS
    : false;

  const logLines = worker.log_tail ?? [];

  return (
    <section className="rounded-md border border-divider p-3 space-y-3 bg-content2">
      <div className="flex items-center flex-wrap justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-semibold text-default-500 uppercase flex items-center gap-1">
            <Activity size={12} /> Worker corriendo
          </span>
          {isStuck && (
            <AppTooltip
              variant="action"
              title={`Sin heartbeat hace más de 10 min (último: ${worker.heartbeat_at}). Puede estar trabado o el proceso murió sin cerrar el estado.`}
            >
              <Chip size="sm" variant="flat" color="warning">Trabado?</Chip>
            </AppTooltip>
          )}
        </div>
        {worker.current_step && (
          <Chip size="sm" variant="flat" color="primary">
            {worker.current_step}
          </Chip>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-default-700">
        <div className="flex items-center gap-1.5 min-w-0">
          <Server size={12} className="text-default-400 flex-shrink-0" />
          <code className="truncate">{worker.host}</code>
        </div>
        <div className="flex items-center gap-1.5">
          <Cpu size={12} className="text-default-400 flex-shrink-0" />
          <code>PID {worker.pid}</code>
        </div>
        <div className="flex items-center gap-1.5">
          <Clock size={12} className="text-default-400 flex-shrink-0" />
          <span>{formatShortDuration(worker.elapsed_sec)}</span>
        </div>
      </div>

      <AppTooltip variant="action" title={worker.worktree_path}>
        <div className="flex items-center gap-1.5 text-xs text-default-600 min-w-0">
          <FolderTree size={12} className="text-default-400 flex-shrink-0" />
          <code className="truncate">{worker.worktree_path}</code>
        </div>
      </AppTooltip>

      {logLines.length > 0 ? (
        <div className="space-y-1">
          <p className="text-[11px] font-semibold text-default-500 uppercase">
            Log tail ({logLines.length} línea{logLines.length === 1 ? "" : "s"})
          </p>
          <pre className="text-[11px] font-mono bg-default-100 rounded p-2 max-h-40 overflow-auto whitespace-pre text-default-800">
            {logLines.join("\n")}
          </pre>
        </div>
      ) : (
        <p className="text-xs text-default-400 italic">
          Sin líneas capturadas.
        </p>
      )}
    </section>
  );
}
