import { useState } from "react";
import {
  AppTooltip,
  type ChartTooltipRow,
} from "../../../../../components/ChartTooltipCard";
import { formatUsd } from "../../../../../lib/formatDuration";
import type { CostPalette } from "../utils/pipelineCostPalette";
import type { PipelineCostSlice } from "../types/pipelineRunModel";

const NUM_FMT = new Intl.NumberFormat("es-AR");

interface Props {
  slices: PipelineCostSlice[];
  /** Resuelve las clases de cada categoría. Es lo que hace genérico al chart:
   *  no sabe si dibuja etapas, servicios o modelos (OCP — se extiende con una
   *  paleta nueva, no tocando este archivo). */
  palette: CostPalette;
  /** Nombre de la unidad que cuenta `slice.count`: "corridas" para etapas,
   *  "tickets" para servicios. Cambia sólo el copy. */
  countLabel: string;
  ariaLabel: string;
}

/** Abrevia un monto para el eje derecho: 1234 → "1.2k". */
function abbrevUsd(v: number): string {
  if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
  if (v >= 100) return `${Math.round(v)}`;
  return v.toFixed(1);
}

/** Combo barras + línea de un desglose de costo.
 *
 *  - **Barras** (eje izquierdo, "% del máximo"): costo y cantidad, side-by-side.
 *  - **Línea** (eje derecho, US$ absolutos): **costo medio por unidad**.
 *
 *  La línea de promedio es la que justifica que esto sea un combo y no dos
 *  barras: es la métrica de **eficiencia**, y es ortogonal al total. Una etapa
 *  puede tener costo total bajo y promedio altísimo — el caso de `design`,
 *  que corre pocas veces y cara. Con sólo totales, ese dato no existe.
 *
 *  Clon de la mecánica de `FixJobPhaseMetricsChart` (SVG + Tailwind + tokens
 *  HeroUI, sin librería), que es la referencia visual que pidió el user. */
export function PipelineCostBreakdownChart({
  slices, palette, countLabel, ariaLabel,
}: Props) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [visible, setVisible] = useState({
    cost: true,
    count: true,
    avg: true,
  });
  const toggle = (k: keyof typeof visible) =>
    setVisible((prev) => ({ ...prev, [k]: !prev[k] }));

  if (slices.length === 0) {
    return (
      <p className="text-xs text-default-400">Sin datos para este período.</p>
    );
  }

  const maxCost = slices.reduce((a, s) => Math.max(a, s.costUsd), 0);
  const maxCount = slices.reduce((a, s) => Math.max(a, s.count), 0);
  const maxAvg = slices.reduce((a, s) => Math.max(a, s.avgCostPerUnit), 0);

  const W = 800;
  const H = 220;
  const PAD_L = 38;
  const PAD_R = 46;
  const PAD_T = 8;
  const PAD_B = 34;
  const chartW = W - PAD_L - PAD_R;
  const chartH = H - PAD_T - PAD_B;
  const colW = chartW / slices.length;
  const barW = Math.min(colW * 0.24, 26);
  const barGap = 3;
  const xCenter = (i: number) => PAD_L + (i + 0.5) * colW;
  const yFromPct = (pct: number) => PAD_T + chartH * (1 - pct / 100);
  const ratio = (v: number, max: number) => (max > 0 ? v / max : 0);
  const GRID_PCT = [0, 25, 50, 75, 100];

  const avgPoints = slices
    .map((s, i) => `${xCenter(i)},${yFromPct(ratio(s.avgCostPerUnit, maxAvg) * 100)}`)
    .join(" ");

  const tooltipRows = (s: PipelineCostSlice): ChartTooltipRow[] => [
    {
      label: "Costo",
      value: formatUsd(s.costUsd),
      color: palette(s.key, slices.indexOf(s)).bg,
      swatchShape: "square",
    },
    {
      label: countLabel,
      value: NUM_FMT.format(s.count),
      color: "bg-default-300",
      swatchShape: "square",
    },
    {
      label: `Promedio / ${countLabel.replace(/s$/, "")}`,
      value: formatUsd(s.avgCostPerUnit),
      color: "bg-foreground",
      swatchShape: "line",
    },
    { label: "Participación", value: `${s.pct.toFixed(1)}%` },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        <MetricToggle
          active={visible.cost}
          onClick={() => toggle("cost")}
          swatch="bg-primary"
          shape="square"
          label="Costo"
        />
        <MetricToggle
          active={visible.count}
          onClick={() => toggle("count")}
          swatch="bg-default-300"
          shape="square"
          label={countLabel[0].toUpperCase() + countLabel.slice(1)}
        />
        <MetricToggle
          active={visible.avg}
          onClick={() => toggle("avg")}
          swatch="bg-foreground"
          shape="line"
          label="Promedio"
        />
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto"
          role="img"
          aria-label={ariaLabel}
        >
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
              {p}%
            </text>
          ))}
          <text
            x={10}
            y={PAD_T + chartH / 2}
            textAnchor="middle"
            transform={`rotate(-90 10 ${PAD_T + chartH / 2})`}
            className="text-[8px] fill-default-500 uppercase tracking-wide"
          >
            % del máximo
          </text>

          {GRID_PCT.map((p) => (
            <text key={`yr-${p}`} x={W - PAD_R + 4} y={yFromPct(p) + 3} textAnchor="start" className="text-[8px] fill-default-500 tabular-nums">
              {abbrevUsd((p / 100) * maxAvg)}
            </text>
          ))}
          <text
            x={W - 8}
            y={PAD_T + chartH / 2}
            textAnchor="middle"
            transform={`rotate(90 ${W - 8} ${PAD_T + chartH / 2})`}
            className="text-[8px] fill-default-500 uppercase tracking-wide"
          >
            US$ prom.
          </text>

          {slices.map((s, i) => {
            const cx = xCenter(i);
            const isFaded = hovered != null && hovered !== s.key;
            const entry = palette(s.key, i);
            return (
              <g key={`bars-${s.key}`} style={{ opacity: isFaded ? 0.35 : 1 }} className="transition-opacity">
                {visible.cost && (
                  <rect
                    x={cx - barW - barGap / 2}
                    y={yFromPct(ratio(s.costUsd, maxCost) * 100)}
                    width={barW}
                    height={chartH * ratio(s.costUsd, maxCost)}
                    rx={1}
                    className={entry.fill}
                  />
                )}
                {visible.count && (
                  <rect
                    x={cx + barGap / 2}
                    y={yFromPct(ratio(s.count, maxCount) * 100)}
                    width={barW}
                    height={chartH * ratio(s.count, maxCount)}
                    rx={1}
                    className="fill-default-300"
                  />
                )}
              </g>
            );
          })}

          {visible.avg && maxAvg > 0 && (
            <g>
              <polyline points={avgPoints} fill="none" strokeWidth="1.5" className="stroke-foreground" />
              {slices.map((s, i) => (
                <circle
                  key={`avg-${s.key}`}
                  cx={xCenter(i)}
                  cy={yFromPct(ratio(s.avgCostPerUnit, maxAvg) * 100)}
                  r={3}
                  strokeWidth="1.5"
                  className="fill-foreground stroke-default-50 transition-opacity"
                  style={{ opacity: hovered != null && hovered !== s.key ? 0.35 : 1 }}
                />
              ))}
            </g>
          )}

          {slices.map((s, i) => (
            <text
              key={`xl-${s.key}`}
              x={xCenter(i)}
              y={H - PAD_B + 13}
              textAnchor="middle"
              className="text-[9px] fill-default-600"
            >
              {s.label.length > 12 ? `${s.label.slice(0, 11)}…` : s.label}
            </text>
          ))}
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
          {slices.map((s) => (
            <AppTooltip
              key={`hover-${s.key}`}
              variant="dense"
              title={s.label}
              rows={tooltipRows(s)}
              placement="top"
            >
              <div
                className="flex-1 cursor-default"
                onMouseEnter={() => setHovered(s.key)}
                onMouseLeave={() => setHovered(null)}
              />
            </AppTooltip>
          ))}
        </div>
      </div>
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
        className={`inline-block ${
          shape === "square" ? "w-3 h-3 rounded-sm" : "w-4 h-0.5"
        } ${swatch} ${active ? "" : "opacity-40"}`}
        aria-hidden
      />
      {label}
    </button>
  );
}
