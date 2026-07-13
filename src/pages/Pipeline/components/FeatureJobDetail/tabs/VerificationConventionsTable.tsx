import { Chip } from "@heroui/chip";
import type { FeatureVerdictConventionCheck } from "../../../../../api/types";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";

export interface VerificationConventionsTableProps {
  checks: FeatureVerdictConventionCheck[];
}

/** Grilla de checks de convenciones (`report.conventions`). Los que no
 *  cumplen suben arriba — es lo que el reviewer tiene que arreglar. */
export function VerificationConventionsTable({
  checks,
}: VerificationConventionsTableProps) {
  if (checks.length === 0) return null;
  const sorted = [...checks].sort((a, b) => {
    if (a.cumple !== b.cumple) return a.cumple ? 1 : -1;
    return a.regla.localeCompare(b.regla);
  });
  const failed = checks.filter((c) => !c.cumple).length;
  return (
    <div className="space-y-1">
      <div className="text-xs font-semibold text-default-500 uppercase flex items-center gap-2">
        <span>Convenciones</span>
        <span className="font-mono text-default-400">
          {checks.length} · {failed} incumplen
        </span>
      </div>
      <div className="rounded-md border border-divider overflow-hidden">
        <table className="w-full text-xs">
          <thead className="bg-default-50 text-default-600">
            <tr>
              <th className="text-left px-2 py-1 font-medium">Regla</th>
              <th className="text-left px-2 py-1 font-medium w-16">Cumple</th>
              <th className="text-left px-2 py-1 font-medium">Archivo</th>
              <th className="text-left px-2 py-1 font-medium">Detalle</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((c, i) => (
              <tr
                key={i}
                className={
                  "border-t border-divider "
                  + (c.cumple ? "" : "bg-danger-50/40")
                }
              >
                <td className="px-2 py-1 text-default-700">{c.regla}</td>
                <td className="px-2 py-1">
                  <Chip
                    size="sm"
                    variant="flat"
                    color={c.cumple ? "success" : "danger"}
                  >
                    {c.cumple ? "Sí" : "No"}
                  </Chip>
                </td>
                <td className="px-2 py-1 font-mono text-default-600 truncate max-w-xs">
                  {c.archivo ?? "—"}
                </td>
                <td className="px-2 py-1 text-default-600">
                  {c.detalle ? (
                    <AppTooltip variant="action" title={c.detalle}>
                      <span className="line-clamp-2">{c.detalle}</span>
                    </AppTooltip>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
