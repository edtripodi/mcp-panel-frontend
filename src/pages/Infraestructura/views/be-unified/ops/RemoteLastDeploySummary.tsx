import { Chip } from "@heroui/chip";
import { AlertTriangle } from "lucide-react";
import type { BeProdLastDeploy, RecreateKind } from "../../../../../api/types";

interface Props {
  lastDeploy: BeProdLastDeploy;
}

function recreateColor(k: RecreateKind): "primary" | "warning" | "secondary" | "default" {
  if (k === "migrate") return "warning";
  if (k === "restart") return "secondary";
  if (k === "deploy" || k === "rolling") return "primary";
  return "default";
}

function statusColor(s: string): "success" | "danger" | "warning" | "default" {
  if (s === "success") return "success";
  if (s === "failed" || s === "request_failed") return "danger";
  if (s === "running" || s === "requested") return "warning";
  return "default";
}

function durationSec(startIso: string, endIso: string | null): number | null {
  const start = Date.parse(startIso);
  if (!Number.isFinite(start)) return null;
  const end = endIso ? Date.parse(endIso) : Date.now();
  if (!Number.isFinite(end)) return null;
  return Math.round((end - start) / 1000);
}

function fmtDuration(sec: number | null): string | null {
  if (sec === null) return null;
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s === 0 ? `${m}m` : `${m}m ${s}s`;
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

/** Sumario compacto de `remote.last_deploy`, la fuente de verdad de "qué
 *  fue lo último que aplicó el hook". Incluye TODOS los campos que trae el
 *  endpoint (`source_ip`, `started_at`, `finished_at`, `error_message`,
 *  `project`/`dir`) que otras vistas del panel no exponen. Se renderiza
 *  arriba de las sub-tabs del `OperativaDetailPanel`. */
export function RemoteLastDeploySummary({ lastDeploy }: Props) {
  const duration = fmtDuration(
    durationSec(lastDeploy.started_at, lastDeploy.finished_at),
  );
  return (
    <div className="rounded-md border border-default-200 bg-default-50 p-3 space-y-2 text-xs">
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="text-[10px] uppercase text-default-500 font-semibold tracking-wide">
          Último apply del hook
        </span>
        <Chip
          size="sm"
          variant="flat"
          color={recreateColor(lastDeploy.recreate)}
          className="text-[10px] h-5"
        >
          {lastDeploy.recreate}
        </Chip>
        <Chip
          size="sm"
          variant="flat"
          color={statusColor(lastDeploy.status)}
          className="text-[10px] h-5"
        >
          {lastDeploy.status}
        </Chip>
        <code className="font-mono text-[11px] text-default-700 ml-auto">
          #{lastDeploy.id}
        </code>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-default-600">
        <Field label="Versión">
          <code className="font-mono">{lastDeploy.version || "—"}</code>
        </Field>
        <Field label="Solicitado por">{lastDeploy.requested_by}</Field>
        <Field label="Desde IP">
          <code className="font-mono">{lastDeploy.source_ip}</code>
        </Field>
        <Field label="Project · dir">
          <code className="font-mono">
            {lastDeploy.project} · {lastDeploy.dir}
          </code>
        </Field>
        <Field label="Inicio">{fmtDate(lastDeploy.started_at)}</Field>
        <Field label="Fin">
          {lastDeploy.finished_at ? fmtDate(lastDeploy.finished_at) : (
            <span className="italic text-default-500">en curso</span>
          )}
        </Field>
        {duration && (
          <Field label="Duración">
            <code className="font-mono">{duration}</code>
          </Field>
        )}
        <Field label="Creado">{fmtDate(lastDeploy.created_at)}</Field>
      </div>
      {lastDeploy.error_message && (
        <div className="rounded-md border border-danger-200 bg-danger-50 p-2 text-danger-800 flex items-start gap-1.5">
          <AlertTriangle size={12} className="mt-0.5 flex-shrink-0" />
          <div className="min-w-0">
            <p className="font-semibold text-[10px] uppercase tracking-wide">
              Error
            </p>
            <pre className="font-mono whitespace-pre-wrap break-all">
              {lastDeploy.error_message}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-1.5 min-w-0">
      <span className="text-[10px] uppercase text-default-500 font-semibold tracking-wide flex-shrink-0">
        {label}
      </span>
      <span className="min-w-0 truncate">{children}</span>
    </div>
  );
}
