import { Chip } from "@heroui/chip";
import { useState } from "react";
import type { FeatureVerdictCall } from "../../../../../api/types";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";
import { formatBytes } from "../../../utils/parseStats";

export interface VerificationCallsTableProps {
  calls: FeatureVerdictCall[];
}

/** Tabla de HTTP calls reproducidas por el validator. Cada fila es una
 *  llamada al service — coloreamos por `ok` (verdes ok=true, danger si falló).
 *  Click en la fila expande `response_extracto` inline; los tamaños se
 *  formatean a base binaria por consistencia con `docker stats`. */
export function VerificationCallsTable({ calls }: VerificationCallsTableProps) {
  const [expanded, setExpanded] = useState<number | null>(null);

  if (calls.length === 0) return null;

  return (
    <div className="space-y-1">
      <div className="text-xs font-semibold text-default-500 uppercase flex items-center gap-2">
        <span>HTTP calls</span>
        <span className="font-mono text-default-400">
          {calls.length} · {calls.filter((c) => !c.ok).length} falladas
        </span>
      </div>
      <div className="rounded-md border border-divider overflow-x-auto">
        <table className="w-full min-w-[640px] text-xs">
          <thead className="bg-default-50 text-default-600">
            <tr>
              <th className="text-left px-2 py-1 font-medium w-16">Método</th>
              <th className="text-left px-2 py-1 font-medium">Endpoint</th>
              <th className="text-left px-2 py-1 font-medium w-14">Status</th>
              <th className="text-left px-2 py-1 font-medium">Esperado</th>
              <th className="text-right px-2 py-1 font-medium w-24">Tamaño</th>
            </tr>
          </thead>
          <tbody>
            {calls.map((c, i) => (
              <CallRow
                key={i}
                call={c}
                expanded={expanded === i}
                onToggle={() => setExpanded(expanded === i ? null : i)}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CallRow({
  call, expanded, onToggle,
}: {
  call: FeatureVerdictCall;
  expanded: boolean;
  onToggle: () => void;
}) {
  const okBg = call.ok
    ? "hover:bg-success-50/40"
    : "bg-danger-50/40 hover:bg-danger-50/60";
  const statusColor = statusChipColor(call.status_code, call.ok);
  const totalBytes = (call.payload_bytes ?? 0) + (call.response_bytes ?? 0);
  return (
    <>
      <tr
        className={`border-t border-divider cursor-pointer ${okBg}`}
        onClick={onToggle}
      >
        <td className="px-2 py-1 font-mono">{call.method}</td>
        <td className="px-2 py-1 font-mono whitespace-nowrap" title={call.api}>
          {call.api}
        </td>
        <td className="px-2 py-1">
          {typeof call.status_code === "number" ? (
            <Chip size="sm" variant="flat" color={statusColor}>
              {call.status_code}
            </Chip>
          ) : (
            <span className="text-default-400">—</span>
          )}
        </td>
        <td className="px-2 py-1 text-default-600 whitespace-nowrap" title={call.esperado}>
          {call.esperado ?? "—"}
        </td>
        <td className="px-2 py-1 text-right font-mono text-default-500">
          {totalBytes > 0 ? formatBytes(totalBytes) : "—"}
        </td>
      </tr>
      {expanded && (
        <tr className="border-t border-divider bg-default-50/60">
          <td colSpan={5} className="px-3 py-2 space-y-1.5">
            {call.payload_resumen && (
              <div className="text-xs">
                <span className="font-semibold text-default-600">Payload:</span>{" "}
                <code className="text-default-700">{call.payload_resumen}</code>
              </div>
            )}
            {call.response_extracto && (
              <div className="text-xs">
                <span className="font-semibold text-default-600">Response:</span>{" "}
                <code className="text-default-700 whitespace-pre-wrap break-all">
                  {call.response_extracto}
                </code>
              </div>
            )}
            {call.nota && (
              <div className="text-xs bg-warning-50 border border-warning-200 rounded p-1.5">
                <AppTooltip variant="action" title="Nota del validator">
                  <span className="font-semibold text-warning-700">Nota:</span>
                </AppTooltip>{" "}
                <span className="text-warning-700">{call.nota}</span>
              </div>
            )}
            {typeof call.response_ms === "number" && call.response_ms > 0 && (
              <div className="text-xs text-default-500">
                Tiempo de respuesta: {call.response_ms} ms
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

function statusChipColor(
  code: number | undefined, ok: boolean,
): "success" | "warning" | "danger" | "default" {
  if (!ok) return "danger";
  if (code == null) return "default";
  if (code >= 500) return "danger";
  if (code >= 400) return "warning";
  if (code >= 300) return "default";
  return "success";
}
