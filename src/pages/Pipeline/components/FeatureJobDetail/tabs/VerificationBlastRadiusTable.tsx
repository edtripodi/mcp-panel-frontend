import { Chip } from "@heroui/chip";
import type { FeatureVerdictBlastEntry } from "../../../../../api/types";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";

export interface VerificationBlastRadiusTableProps {
  entries: FeatureVerdictBlastEntry[];
}

/** Matriz `blast_radius`: qué símbolo tocado por el diff fue probado, y si
 *  el candidato aledaño quedó afectado. Ordenamos con afectados arriba —
 *  eso es lo que el reviewer necesita ver primero. */
export function VerificationBlastRadiusTable({
  entries,
}: VerificationBlastRadiusTableProps) {
  if (entries.length === 0) return null;
  const sorted = [...entries].sort((a, b) => {
    if (a.afectado !== b.afectado) return a.afectado ? -1 : 1;
    if (a.probado !== b.probado) return a.probado ? -1 : 1;
    return a.simbolo.localeCompare(b.simbolo);
  });
  const affected = entries.filter((e) => e.afectado).length;
  return (
    <div className="space-y-1">
      <div className="text-xs font-semibold text-default-500 uppercase flex items-center gap-2">
        <span>Blast radius</span>
        <span className="font-mono text-default-400">
          {entries.length} · {affected} afectado{affected === 1 ? "" : "s"}
        </span>
      </div>
      <div className="rounded-md border border-divider overflow-x-auto">
        <table className="w-full min-w-[640px] text-xs">
          <thead className="bg-default-50 text-default-600">
            <tr>
              <th className="text-left px-2 py-1 font-medium">Símbolo</th>
              <th className="text-left px-2 py-1 font-medium w-16">Probado</th>
              <th className="text-left px-2 py-1 font-medium w-16">Afectado</th>
              <th className="text-left px-2 py-1 font-medium">Candidato</th>
              <th className="text-left px-2 py-1 font-medium">Justificación</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((e, i) => (
              <tr
                key={i}
                className={
                  "border-t border-divider "
                  + (e.afectado ? "bg-danger-50/40" : "")
                }
              >
                <td className="px-2 py-1 font-mono text-default-700">
                  {e.simbolo}
                </td>
                <td className="px-2 py-1">
                  <BoolChip value={e.probado} truthy="Sí" falsy="No" tone="neutral" />
                </td>
                <td className="px-2 py-1">
                  <BoolChip value={e.afectado} truthy="Sí" falsy="No" tone="danger" />
                </td>
                <td className="px-2 py-1 text-default-700">{e.candidato}</td>
                <td className="px-2 py-1 text-default-600">
                  <AppTooltip variant="action" title={e.justificacion}>
                    <span className="line-clamp-2">{e.justificacion}</span>
                  </AppTooltip>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function BoolChip({
  value, truthy, falsy, tone,
}: {
  value: boolean;
  truthy: string;
  falsy: string;
  tone: "neutral" | "danger";
}) {
  if (tone === "danger") {
    return (
      <Chip size="sm" variant="flat" color={value ? "danger" : "success"}>
        {value ? truthy : falsy}
      </Chip>
    );
  }
  return (
    <Chip size="sm" variant="flat" color={value ? "primary" : "default"}>
      {value ? truthy : falsy}
    </Chip>
  );
}
