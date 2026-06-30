import { Chip } from "@heroui/chip";
import type { FixJobCostSummary as Summary } from "../api/types";
import { formatUsd } from "../pages/Metrics/utils/formatDuration";

const TOKEN_FMT = new Intl.NumberFormat("es-AR");

function fmtTokens(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "Tokens no informados";
  return TOKEN_FMT.format(v);
}

function fmtCost(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "Costo no informado";
  return formatUsd(v);
}

export interface FixJobCostSummaryProps {
  summary: Summary | null | undefined;
}

/** Header de costo del FixJob: total + tokens agregados + chips por fase
 *  (`triage`, `fixer`, `v1`, `v2`, `v3`). Fallback contextual cuando el
 *  backend no devuelve summary (corridas viejas). */
export function FixJobCostSummary({ summary }: FixJobCostSummaryProps) {
  if (!summary) {
    return (
      <p className="text-xs text-default-500 bg-default-50 rounded p-2">
        Costo de la corrida no disponible (registro previo al tracking de
        métricas por fase).
      </p>
    );
  }

  const byPhase = Object.entries(summary.by_phase ?? {});

  return (
    <div className="bg-default-50 rounded p-3 space-y-2">
      <p className="text-xs font-semibold text-default-500 uppercase">
        Costo total de la corrida
      </p>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <span className="text-base font-semibold text-foreground">
          {fmtCost(summary.total_cost_usd)}
        </span>
        <span className="text-xs text-default-500">
          {fmtTokens(summary.total_input_tokens)} tok entrada
          {" · "}
          {fmtTokens(summary.total_output_tokens)} tok salida
        </span>
      </div>
      {byPhase.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {byPhase.map(([phase, entry]) => (
            <Chip key={phase} size="sm" variant="flat" color="default">
              <code className="text-xs">{phase}</code>
              {" "}· {fmtCost(entry?.cost_usd)}
              {entry?.count != null && entry.count > 1
                ? ` (×${entry.count})`
                : ""}
            </Chip>
          ))}
        </div>
      )}
    </div>
  );
}
