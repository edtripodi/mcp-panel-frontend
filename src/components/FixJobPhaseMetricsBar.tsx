import { Tooltip } from "@heroui/tooltip";
import { useMemo, useState } from "react";
import type { FixJobPhase } from "../api/types";
import {
  formatDurationSeconds,
  formatUsd,
} from "../pages/Metrics/utils/formatDuration";

const TOKEN_FMT = new Intl.NumberFormat("es-AR");

const PHASE_LABEL: Record<string, string> = {
  triage: "Triage",
  fixer: "Fixer",
  v1: "V1 · Diff",
  v2: "V2 · E2E",
  v3: "V3 · Seguridad",
  verify_diff: "V1 · Diff",
  verify_e2e: "V2 · E2E",
  verify_security: "V3 · Seguridad",
};

const PHASE_BG: Record<string, string> = {
  triage: "bg-secondary",
  fixer: "bg-primary",
  v1: "bg-warning",
  v2: "bg-warning-400",
  v3: "bg-warning-300",
  verify_diff: "bg-warning",
  verify_e2e: "bg-warning-400",
  verify_security: "bg-warning-300",
};

// Orden canónico del pipeline para que las barras queden ordenadas como en
// la realidad (triage → fixer → V1 → V2 → V3) sin depender del Map de inserción.
const PHASE_ORDER: Record<string, number> = {
  triage: 0,
  fixer: 1,
  v1: 2,
  verify_diff: 2,
  v2: 3,
  verify_e2e: 3,
  v3: 4,
  verify_security: 4,
};

type Metric =
  | "duration_s"
  | "cost_usd"
  | "input_tokens"
  | "output_tokens"
  | "num_turns";

interface MetricDef {
  key: Metric;
  label: string;
  format: (v: number) => string;
  /** Algunos contadores tienen sentido sólo como suma (turnos = total turnos
   *  de la fase). Otros como promedio. Por simplicidad sumamos todo y dejamos
   *  el `count` visible en el tooltip. */
  unit: string;
}

const METRICS: MetricDef[] = [
  {
    key: "cost_usd",
    label: "Costo",
    format: (v) => formatUsd(v),
    unit: "USD",
  },
  {
    key: "duration_s",
    label: "Duración",
    format: (v) => formatDurationSeconds(v),
    unit: "tiempo",
  },
  {
    key: "input_tokens",
    label: "Tokens entrada",
    format: (v) => TOKEN_FMT.format(Math.round(v)),
    unit: "tokens",
  },
  {
    key: "output_tokens",
    label: "Tokens salida",
    format: (v) => TOKEN_FMT.format(Math.round(v)),
    unit: "tokens",
  },
  {
    key: "num_turns",
    label: "Turnos",
    format: (v) => TOKEN_FMT.format(Math.round(v)),
    unit: "turnos",
  },
];

interface AggregatedPhase {
  phase: string;
  label: string;
  bg: string;
  count: number;
  values: Record<Metric, number>;
}

function aggregate(phases: FixJobPhase[]): AggregatedPhase[] {
  const map = new Map<string, AggregatedPhase>();
  for (const p of phases) {
    const key = p.phase;
    const existing = map.get(key);
    const entry: AggregatedPhase = existing ?? {
      phase: key,
      label: PHASE_LABEL[key] ?? key,
      bg: PHASE_BG[key] ?? "bg-default-300",
      count: 0,
      values: {
        duration_s: 0,
        cost_usd: 0,
        input_tokens: 0,
        output_tokens: 0,
        num_turns: 0,
      },
    };
    entry.count += 1;
    entry.values.duration_s += p.duration_s ?? 0;
    entry.values.cost_usd += p.cost_usd ?? 0;
    entry.values.input_tokens += p.input_tokens ?? 0;
    entry.values.output_tokens += p.output_tokens ?? 0;
    entry.values.num_turns += p.num_turns ?? 0;
    map.set(key, entry);
  }
  return [...map.values()].sort(
    (a, b) => (PHASE_ORDER[a.phase] ?? 99) - (PHASE_ORDER[b.phase] ?? 99),
  );
}

export interface FixJobPhaseMetricsBarProps {
  phases: FixJobPhase[];
}

/** Bar chart de métricas agregadas por fase del pipeline. Cada barra es una
 *  fase (triage, fixer, V1, V2, V3); la altura escala respecto al máximo de la
 *  métrica seleccionada. Hover sobre la barra abre tooltip con valor absoluto,
 *  porcentaje del total y count de runs. El selector de métrica sirve para
 *  comparar el costo, duración y tokens sin recargar. */
export function FixJobPhaseMetricsBar({ phases }: FixJobPhaseMetricsBarProps) {
  const [metric, setMetric] = useState<Metric>("cost_usd");

  const data = useMemo(() => aggregate(phases), [phases]);
  const metricDef = METRICS.find((m) => m.key === metric) ?? METRICS[0];

  const max = useMemo(
    () => data.reduce((acc, d) => Math.max(acc, d.values[metric]), 0),
    [data, metric],
  );
  const total = useMemo(
    () => data.reduce((acc, d) => acc + d.values[metric], 0),
    [data, metric],
  );

  if (data.length === 0) return null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-xs font-semibold text-default-500 uppercase">
          Métricas por fase
        </p>
        <div
          role="tablist"
          aria-label="Seleccionar métrica"
          className="flex flex-wrap gap-1 ml-auto"
        >
          {METRICS.map((m) => {
            const isActive = m.key === metric;
            return (
              <button
                key={m.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setMetric(m.key)}
                className={`text-xs px-2.5 py-1 rounded-md transition-colors ${
                  isActive
                    ? "bg-primary text-primary-foreground font-medium"
                    : "bg-default-100 text-default-600 hover:bg-default-200"
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-end gap-2 md:gap-3 h-36 md:h-40 bg-default-50 rounded-md p-3">
        {data.map((d) => {
          const value = d.values[metric];
          const pctOfMax = max > 0 ? (value / max) * 100 : 0;
          const pctOfTotal = total > 0 ? (value / total) * 100 : 0;
          const tooltipText = value > 0
            ? `${d.label} · ${metricDef.format(value)} (${pctOfTotal.toFixed(1)}% del total) · ${d.count} run${d.count === 1 ? "" : "s"}`
            : `${d.label} · sin datos para ${metricDef.label.toLowerCase()}`;
          return (
            <Tooltip
              key={d.phase}
              content={tooltipText}
              placement="top"
              delay={150}
              closeDelay={50}
            >
              <div className="flex-1 flex flex-col justify-end h-full min-w-0 cursor-default group">
                <span
                  className="text-[10px] text-center text-default-500 tabular-nums mb-1 truncate"
                  aria-hidden
                >
                  {value > 0 ? metricDef.format(value) : ""}
                </span>
                <div className="w-full flex-1 flex flex-col justify-end">
                  <div
                    className={`${d.bg} rounded-t-md transition-all group-hover:opacity-80`}
                    style={{
                      height: `${pctOfMax}%`,
                      minHeight: value > 0 ? 4 : 2,
                      opacity: value > 0 ? 1 : 0.25,
                    }}
                  />
                </div>
              </div>
            </Tooltip>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-default-500">
        {data.map((d) => (
          <span key={`legend-${d.phase}`} className="flex items-center gap-1.5">
            <span
              className={`inline-block w-2.5 h-2.5 rounded-sm ${d.bg}`}
              aria-hidden
            />
            <span className="text-default-700">{d.label}</span>
            <span className="text-default-400">
              ({d.count} run{d.count === 1 ? "" : "s"})
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}
