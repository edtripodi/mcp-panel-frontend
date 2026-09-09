import { useState } from "react";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";
import {
  formatDurationSeconds,
  formatUsd,
} from "../../../../../lib/formatDuration";
import type {
  PipelineCostBucket,
  PipelineCostPeriodPoint,
} from "../../../../../api/types";

const NUM_FMT = new Intl.NumberFormat("es-AR");

type MetricKey = "cost" | "runs" | "turns" | "agent";

interface Props {
  points: PipelineCostPeriodPoint[];
  bucket: PipelineCostBucket;
  onBucketChange: (b: PipelineCostBucket) => void;
}

const BUCKETS: { value: PipelineCostBucket; label: string }[] = [
  { value: "day", label: "Día" },
  { value: "week", label: "Semana" },
  { value: "month", label: "Mes" },
];

/** Etiqueta corta del eje X. `period` viene `YYYY-MM-DD` en TZ Argentina. */
function shortLabel(period: string, bucket: PipelineCostBucket): string {
  const parts = String(period ?? "").split("-");
  if (parts.length < 3) return period;
  const [y, m, d] = parts;
  if (bucket === "month") return `${m}/${y.slice(2)}`;
  return `${d}/${m}`;
}

function abbrevUsd(v: number): string {
  if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
  return v >= 100 ? `${Math.round(v)}` : v.toFixed(1);
}

/** Serie temporal del gasto. Combo barras + línea con doble eje — el chart que
 *  el user pidió explícitamente como referencia (`FixJobPhaseMetricsChart`).
 *
 *  Es el único chart del dashboard donde el orden del eje X es cronológico
 *  real; en los demás el orden es de flujo o de magnitud.
 *
 *  - **Barra** (eje izq., % del máximo): `cost_usd`.
 *  - **Línea** (eje der., US$ absolutos): `runs`, `turns` y `agent_time_s`
 *    quedan apagadas por default para que la primera lectura sea la plata.
 *
 *  ⚠ La footnote sobre el criterio de agrupamiento va **siempre visible, no en
 *  un tooltip**: `by_period` agrupa por cuándo ARRANCÓ el ticket, no por
 *  cuándo se gastó. Medido sobre la misma ventana de 4 días: US$993 por inicio
 *  vs US$1.275 por gasto real. Alguien que lea el chart sin ese dato saca una
 *  conclusión equivocada sobre qué día se gastó plata, y un tooltip es
 *  justamente lo que no se lee. */
export function PipelineCostOverTimeChart({
  points, bucket, onBucketChange,
}: Props) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [visible, setVisible] = useState<Record<MetricKey, boolean>>({
    cost: true,
    runs: true,
    turns: false,
    agent: false,
  });
  const toggle = (k: MetricKey) =>
    setVisible((prev) => ({ ...prev, [k]: !prev[k] }));

  const bucketPicker = (
    <div className="flex gap-1" role="group" aria-label="Agrupar por">
      {BUCKETS.map((b) => (
        <button
          key={b.value}
          type="button"
          onClick={() => onBucketChange(b.value)}
          aria-pressed={bucket === b.value}
          className={`text-[11px] px-2 py-1 rounded-md transition-colors ${
            bucket === b.value
              ? "bg-default-200 text-default-700"
              : "bg-default-50 text-default-400 hover:bg-default-100"
          }`}
        >
          {b.label}
        </button>
      ))}
    </div>
  );

  if (points.length === 0) {
    return (
      <div className="space-y-3">
        {bucketPicker}
        <p className="text-xs text-default-400">Sin datos para este período.</p>
      </div>
    );
  }

  const maxCost = points.reduce((a, p) => Math.max(a, p.cost_usd ?? 0), 0);
  const maxRuns = points.reduce((a, p) => Math.max(a, p.runs ?? 0), 0);
  const maxTurns = points.reduce((a, p) => Math.max(a, p.turns ?? 0), 0);
  const maxAgent = points.reduce((a, p) => Math.max(a, p.agent_time_s ?? 0), 0);

  const W = 800;
  const H = 220;
  const PAD_L = 38;
  const PAD_R = 46;
  const PAD_T = 8;
  const PAD_B = 34;
  const chartW = W - PAD_L - PAD_R;
  const chartH = H - PAD_T - PAD_B;
  const colW = chartW / points.length;
  const barW = Math.max(1.5, Math.min(colW * 0.55, 24));
  const xCenter = (i: number) => PAD_L + (i + 0.5) * colW;
  const yFromPct = (pct: number) => PAD_T + chartH * (1 - pct / 100);
  const ratio = (v: number, max: number) => (max > 0 ? v / max : 0);
  const GRID_PCT = [0, 25, 50, 75, 100];

  const linePoints = (get: (p: PipelineCostPeriodPoint) => number, max: number) =>
    points.map((p, i) => `${xCenter(i)},${yFromPct(ratio(get(p), max) * 100)}`).join(" ");

  // Con muchos buckets las etiquetas se pisan: se saltean para dejar ~12.
  const labelEvery = Math.max(1, Math.ceil(points.length / 12));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          <MetricToggle active={visible.cost} onClick={() => toggle("cost")} swatch="bg-primary" shape="square" label="Costo" />
          <MetricToggle active={visible.runs} onClick={() => toggle("runs")} swatch="bg-warning" shape="line" label="Tickets" />
          <MetricToggle active={visible.turns} onClick={() => toggle("turns")} swatch="bg-danger" shape="line" label="Turnos" />
          <MetricToggle active={visible.agent} onClick={() => toggle("agent")} swatch="bg-default-400" shape="line" label="Cómputo" />
        </div>
        {bucketPicker}
      </div>

      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Serie temporal del gasto del pipeline">
          <g className="stroke-default-200" strokeWidth="0.5" strokeDasharray="2 3">
            {GRID_PCT.map((p) => (
              <line key={p} x1={PAD_L} y1={yFromPct(p)} x2={W - PAD_R} y2={yFromPct(p)} />
            ))}
          </g>

          <line x1={PAD_L} y1={H - PAD_B} x2={W - PAD_R} y2={H - PAD_B} className="stroke-default-300" strokeWidth="0.7" />
          <line x1={PAD_L} y1={PAD_T} x2={PAD_L} y2={H - PAD_B} className="stroke-default-300" strokeWidth="0.7" />
          <line x1={W - PAD_R} y1={PAD_T} x2={W - PAD_R} y2={H - PAD_B} className="stroke-default-300" strokeWidth="0.7" />

          {GRID_PCT.map((p) => (
            <text key={`yl-${p}`} x={PAD_L - 4} y={yFromPct(p) + 3} textAnchor="end" className="text-[8px] fill-default-500 tabular-nums">
              {abbrevUsd((p / 100) * maxCost)}
            </text>
          ))}
          <text x={10} y={PAD_T + chartH / 2} textAnchor="middle" transform={`rotate(-90 10 ${PAD_T + chartH / 2})`} className="text-[8px] fill-default-500 uppercase tracking-wide">
            US$
          </text>
          {GRID_PCT.map((p) => (
            <text key={`yr-${p}`} x={W - PAD_R + 4} y={yFromPct(p) + 3} textAnchor="start" className="text-[8px] fill-default-500 tabular-nums">
              {Math.round((p / 100) * maxRuns)}
            </text>
          ))}
          <text x={W - 8} y={PAD_T + chartH / 2} textAnchor="middle" transform={`rotate(90 ${W - 8} ${PAD_T + chartH / 2})`} className="text-[8px] fill-default-500 uppercase tracking-wide">
            tickets
          </text>

          {visible.cost &&
            points.map((p, i) => {
              const isFaded = hovered != null && hovered !== p.period;
              const r = ratio(p.cost_usd ?? 0, maxCost);
              return (
                <rect
                  key={`bar-${p.period}`}
                  x={xCenter(i) - barW / 2}
                  y={yFromPct(r * 100)}
                  width={barW}
                  height={chartH * r}
                  rx={1}
                  className="fill-primary transition-opacity"
                  style={{ opacity: isFaded ? 0.35 : 1 }}
                />
              );
            })}

          {visible.runs && maxRuns > 0 && (
            <polyline points={linePoints((p) => p.runs ?? 0, maxRuns)} fill="none" strokeWidth="1.5" className="stroke-warning" />
          )}
          {visible.turns && maxTurns > 0 && (
            <polyline points={linePoints((p) => p.turns ?? 0, maxTurns)} fill="none" strokeWidth="1.5" className="stroke-danger" />
          )}
          {visible.agent && maxAgent > 0 && (
            <polyline points={linePoints((p) => p.agent_time_s ?? 0, maxAgent)} fill="none" strokeWidth="1.5" className="stroke-default-400" />
          )}

          {points.map((p, i) =>
            i % labelEvery === 0 ? (
              <text key={`xl-${p.period}`} x={xCenter(i)} y={H - PAD_B + 13} textAnchor="middle" className="text-[8px] fill-default-600">
                {shortLabel(p.period, bucket)}
              </text>
            ) : null,
          )}
        </svg>

        <div
          className="absolute flex"
          style={{
            left: `${(PAD_L / W) * 100}%`,
            right: `${(PAD_R / W) * 100}%`,
            top: `${(PAD_T / H) * 100}%`,
            bottom: `${(PAD_B / H) * 100}%`,
          }}
          aria-hidden
        >
          {points.map((p) => (
            <AppTooltip
              key={`hover-${p.period}`}
              variant="dense"
              title={p.period}
              rows={[
                { label: "Costo", value: formatUsd(p.cost_usd), color: "bg-primary", swatchShape: "square" },
                { label: "Tickets", value: NUM_FMT.format(p.runs ?? 0), color: "bg-warning", swatchShape: "line" },
                { label: "Turnos", value: NUM_FMT.format(p.turns ?? 0), color: "bg-danger", swatchShape: "line" },
                { label: "Cómputo", value: formatDurationSeconds(p.agent_time_s), color: "bg-default-400", swatchShape: "line" },
              ]}
              placement="top"
            >
              <div
                className="flex-1 cursor-default"
                onMouseEnter={() => setHovered(p.period)}
                onMouseLeave={() => setHovered(null)}
              />
            </AppTooltip>
          ))}
        </div>
      </div>

      <p className="text-[11px] text-default-400 leading-snug">
        Cada barra agrupa por el día en que el ticket <strong>arrancó</strong>,
        no por cuándo se gastó la plata: un feature que corre tres días suma
        todo su costo al día que empezó. Zona horaria Argentina.
      </p>
    </div>
  );
}

function MetricToggle({
  active, onClick, swatch, shape, label,
}: {
  active: boolean;
  onClick: () => void;
  swatch: string;
  shape: "square" | "line";
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={`${active ? "Ocultar" : "Mostrar"} ${label}`}
      className={`flex items-center gap-1.5 text-[11px] px-2 py-1 rounded-md transition-colors ${
        active
          ? "bg-default-100 text-default-700 hover:bg-default-200"
          : "bg-default-50 text-default-400 hover:bg-default-100"
      }`}
    >
      <span
        className={`inline-block ${shape === "square" ? "w-3 h-3 rounded-sm" : "w-4 h-0.5"} ${swatch} ${active ? "" : "opacity-40"}`}
        aria-hidden
      />
      {label}
    </button>
  );
}
