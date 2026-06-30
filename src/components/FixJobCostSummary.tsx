import { Chip } from "@heroui/chip";
import type { FixJobCostSummary as Summary } from "../api/types";
import { formatUsd } from "../pages/Metrics/utils/formatDuration";
import { FixJobCostDonut } from "./FixJobCostDonut";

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
  /** Si false, omite el donut y deja sólo el header textual + chips por fase.
   *  Útil cuando un contenedor superior ya muestra el gráfico (ej. el modal
   *  de detalle de fix_job tiene los charts en la columna sticky). */
  showChart?: boolean;
}

/** Header de costo del FixJob: donut interactivo del desglose por fase
 *  (`triage`, `fixer`, `v1`, `v2`, `v3`) con legend, totales agregados y
 *  fallback contextual cuando el backend no devuelve summary (corridas
 *  viejas). Hover en la rebanada/legend resalta y muestra el detalle en el
 *  centro de la dona. */
export function FixJobCostSummary({
  summary, showChart = true,
}: FixJobCostSummaryProps) {
  if (!summary) {
    return (
      <p className="text-xs text-default-500 bg-default-50 rounded p-2">
        Costo de la corrida no disponible (registro previo al tracking de
        métricas por fase).
      </p>
    );
  }

  const byPhase = Object.entries(summary.by_phase ?? {});
  const hasChartData = byPhase.some(
    ([, v]) => v && Number.isFinite(v.cost_usd) && v.cost_usd > 0,
  );

  return (
    <div className="bg-default-50 rounded-md p-3 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-xs font-semibold text-default-500 uppercase">
          Costo total de la corrida
        </p>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-xs text-default-500">
          <span className="text-base font-semibold text-foreground">
            {fmtCost(summary.total_cost_usd)}
          </span>
          <span>
            {fmtTokens(summary.total_input_tokens)} tok entrada
            {" · "}
            {fmtTokens(summary.total_output_tokens)} tok salida
          </span>
        </div>
      </div>

      {hasChartData && showChart ? (
        <FixJobCostDonut summary={summary} />
      ) : byPhase.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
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
      ) : (
        <p className="text-xs text-default-500">
          Sin desglose por fase disponible para esta corrida.
        </p>
      )}
    </div>
  );
}
