import { Tooltip } from "@heroui/tooltip";
import { useMemo, useState } from "react";
import type { FixJobPhase } from "../api/types";
import {
  formatDurationSeconds,
} from "../pages/Metrics/utils/formatDuration";
import { CHART_TOOLTIP_CLASSES, ChartTooltipCard } from "./ChartTooltipCard";

const NUM_FMT = new Intl.NumberFormat("es-AR");

const PHASE_LABEL: Record<string, string> = {
  triage: "Triage",
  fixer: "Fixer",
  v1: "V1",
  v2: "V2",
  v3: "V3",
  verify_diff: "V1",
  verify_e2e: "V2",
  verify_security: "V3",
};

// Orden canónico del pipeline para que las columnas queden ordenadas como en
// la realidad (triage → fixer → V1 → V2 → V3).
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

type MetricKey = "duration_s" | "num_turns" | "input_tokens" | "output_tokens";

/** Tokens semánticos válidos para los colores configurables. Limitamos el
 *  conjunto para que Tailwind vea las clases estáticas y no las purgue. */
export type LineColor =
  | "danger" | "success" | "primary" | "secondary" | "warning";

const STROKE_CLASS: Record<LineColor, string> = {
  danger: "stroke-danger",
  success: "stroke-success",
  primary: "stroke-primary",
  secondary: "stroke-secondary",
  warning: "stroke-warning",
};
const FILL_CLASS: Record<LineColor, string> = {
  danger: "fill-danger",
  success: "fill-success",
  primary: "fill-primary",
  secondary: "fill-secondary",
  warning: "fill-warning",
};
const BG_CLASS: Record<LineColor, string> = {
  danger: "bg-danger",
  success: "bg-success",
  primary: "bg-primary",
  secondary: "bg-secondary",
  warning: "bg-warning",
};

interface Aggregated {
  phase: string;
  label: string;
  count: number;
  duration_s: number;
  num_turns: number;
  input_tokens: number;
  output_tokens: number;
}

function aggregate(phases: FixJobPhase[]): Aggregated[] {
  const map = new Map<string, Aggregated>();
  for (const p of phases) {
    const key = p.phase;
    const existing = map.get(key);
    const entry: Aggregated = existing ?? {
      phase: key,
      label: PHASE_LABEL[key] ?? key,
      count: 0,
      duration_s: 0,
      num_turns: 0,
      input_tokens: 0,
      output_tokens: 0,
    };
    entry.count += 1;
    entry.duration_s += p.duration_s ?? 0;
    entry.num_turns += p.num_turns ?? 0;
    entry.input_tokens += p.input_tokens ?? 0;
    entry.output_tokens += p.output_tokens ?? 0;
    map.set(key, entry);
  }
  return [...map.values()].sort(
    (a, b) => (PHASE_ORDER[a.phase] ?? 99) - (PHASE_ORDER[b.phase] ?? 99),
  );
}

/** Abrevia tokens para el axis derecho: 1234 → "1.2k", 234567 → "235k". */
function abbrevTokens(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 10_000) return `${Math.round(v / 1000)}k`;
  if (v >= 1_000) return `${(v / 1000).toFixed(1)}k`;
  return `${Math.round(v)}`;
}

export interface FixJobPhaseMetricsChartProps {
  phases: FixJobPhase[];
  /** Si está, el componente se vuelve controlled: el highlight de columna
   *  viene del consumidor. Si no, no hay highlight cross-columna. */
  hoveredPhase?: string | null;
  onHoverPhase?: (phase: string | null) => void;
  /** Color del trazo de tokens in. Default: `danger` (rojo). */
  inputTokensColor?: LineColor;
  /** Color del trazo de tokens out. Default: `success` (verde). */
  outputTokensColor?: LineColor;
}

/** Combo chart por fase del pipeline:
 *  - **Barras** (eje izquierdo, "% del máximo"): duración y turnos, side-by-side
 *    por fase, color base + shade más claro para que se lean como un par.
 *  - **Líneas** (eje derecho, tokens absolutos): tokens in y tokens out con
 *    polyline real y dots por fase. Comparten escala (max global) → directamente
 *    comparables entre sí.
 *  Cada métrica es toggleable. Costo NO está acá (vive en el donut "Costo por
 *  fase" — evitamos duplicar). */
export function FixJobPhaseMetricsChart({
  phases,
  hoveredPhase,
  onHoverPhase,
  inputTokensColor = "danger",
  outputTokensColor = "success",
}: FixJobPhaseMetricsChartProps) {
  const [internalHovered, setInternalHovered] = useState<string | null>(null);
  const isControlled = hoveredPhase !== undefined;
  const hovered = isControlled ? hoveredPhase : internalHovered;
  const setHovered = (v: string | null) => {
    if (!isControlled) setInternalHovered(v);
    onHoverPhase?.(v);
  };

  const [visible, setVisible] = useState<Record<MetricKey, boolean>>({
    duration_s: true,
    num_turns: true,
    input_tokens: true,
    output_tokens: true,
  });
  const toggle = (key: MetricKey) =>
    setVisible((prev) => ({ ...prev, [key]: !prev[key] }));

  const data = useMemo(() => aggregate(phases), [phases]);
  const maxes = useMemo(() => ({
    duration_s: data.reduce((a, d) => Math.max(a, d.duration_s), 0),
    num_turns: data.reduce((a, d) => Math.max(a, d.num_turns), 0),
    input_tokens: data.reduce((a, d) => Math.max(a, d.input_tokens), 0),
    output_tokens: data.reduce((a, d) => Math.max(a, d.output_tokens), 0),
  }), [data]);
  const tokensMax = Math.max(maxes.input_tokens, maxes.output_tokens);

  if (data.length === 0) return null;

  // Layout SVG en coordenadas internas. `w-full h-auto` lo escala manteniendo
  // aspecto. ViewBox wide (4:1) para que el chart rendee con altura ≈ 1/4 del
  // ancho contenedor (cabe holgado en la card sticky sin dominarla). Padding
  // interior reservado para axis labels.
  const W = 800;
  const H = 200;
  const PAD_L = 38;
  const PAD_R = 42;
  const PAD_T = 8;
  const PAD_B = 26;
  const chartW = W - PAD_L - PAD_R;
  const chartH = H - PAD_T - PAD_B;
  const colW = chartW / data.length;
  const barW = Math.min(colW * 0.22, 28);
  const barGap = 3;
  const xCenter = (i: number) => PAD_L + (i + 0.5) * colW;
  const yFromPct = (pct: number) => PAD_T + chartH * (1 - pct / 100);
  const barTop = (value: number, max: number) =>
    yFromPct(max > 0 ? (value / max) * 100 : 0);
  const barHeight = (value: number, max: number) =>
    chartH * (max > 0 ? value / max : 0);
  const lineY = (value: number) =>
    yFromPct(tokensMax > 0 ? (value / tokensMax) * 100 : 0);

  const GRID_PCT = [0, 25, 50, 75, 100];

  const inputLinePoints = data
    .map((d, i) => `${xCenter(i)},${lineY(d.input_tokens)}`)
    .join(" ");
  const outputLinePoints = data
    .map((d, i) => `${xCenter(i)},${lineY(d.output_tokens)}`)
    .join(" ");

  const buildTooltip = (d: Aggregated) => (
    <ChartTooltipCard
      title={d.label}
      subtitle={d.count > 1 ? `${d.count} runs` : undefined}
      rows={[
        {
          label: "Duración",
          value: formatDurationSeconds(d.duration_s),
          color: "bg-primary",
          swatchShape: "square",
        },
        {
          label: "Turnos",
          value: NUM_FMT.format(d.num_turns),
          color: "bg-primary-300",
          swatchShape: "square",
        },
        {
          label: "Tokens in",
          value: NUM_FMT.format(d.input_tokens),
          color: BG_CLASS[inputTokensColor],
          swatchShape: "line",
        },
        {
          label: "Tokens out",
          value: NUM_FMT.format(d.output_tokens),
          color: BG_CLASS[outputTokensColor],
          swatchShape: "line",
        },
      ]}
    />
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        <MetricToggle
          active={visible.duration_s}
          onClick={() => toggle("duration_s")}
          swatch="bg-primary"
          shape="square"
          label="Duración"
        />
        <MetricToggle
          active={visible.num_turns}
          onClick={() => toggle("num_turns")}
          swatch="bg-primary-300"
          shape="square"
          label="Turnos"
        />
        <MetricToggle
          active={visible.input_tokens}
          onClick={() => toggle("input_tokens")}
          swatch={BG_CLASS[inputTokensColor]}
          shape="line"
          label="Tokens in"
        />
        <MetricToggle
          active={visible.output_tokens}
          onClick={() => toggle("output_tokens")}
          swatch={BG_CLASS[outputTokensColor]}
          shape="line"
          label="Tokens out"
        />
      </div>

      <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto"
        role="img"
        aria-label="Combo chart de métricas por fase: barras de duración y turnos, líneas de tokens in y out."
      >
        <g
          className="stroke-default-200"
          strokeWidth="0.5"
          strokeDasharray="2 3"
        >
          {GRID_PCT.map((p) => (
            <line
              key={p}
              x1={PAD_L}
              y1={yFromPct(p)}
              x2={W - PAD_R}
              y2={yFromPct(p)}
            />
          ))}
        </g>

        <line
          x1={PAD_L}
          y1={H - PAD_B}
          x2={W - PAD_R}
          y2={H - PAD_B}
          className="stroke-default-300"
          strokeWidth="0.7"
        />
        <line
          x1={PAD_L}
          y1={PAD_T}
          x2={PAD_L}
          y2={H - PAD_B}
          className="stroke-default-300"
          strokeWidth="0.7"
        />
        <line
          x1={W - PAD_R}
          y1={PAD_T}
          x2={W - PAD_R}
          y2={H - PAD_B}
          className="stroke-default-300"
          strokeWidth="0.7"
        />

        {GRID_PCT.map((p) => (
          <text
            key={`yl-${p}`}
            x={PAD_L - 4}
            y={yFromPct(p) + 3}
            textAnchor="end"
            className="text-[8px] fill-default-500 tabular-nums"
          >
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
          <text
            key={`yr-${p}`}
            x={W - PAD_R + 4}
            y={yFromPct(p) + 3}
            textAnchor="start"
            className="text-[8px] fill-default-500 tabular-nums"
          >
            {abbrevTokens((p / 100) * tokensMax)}
          </text>
        ))}
        <text
          x={W - 8}
          y={PAD_T + chartH / 2}
          textAnchor="middle"
          transform={`rotate(90 ${W - 8} ${PAD_T + chartH / 2})`}
          className="text-[8px] fill-default-500 uppercase tracking-wide"
        >
          tokens
        </text>

        {data.map((d, i) => {
          const cx = xCenter(i);
          const isHovered = hovered === d.phase;
          const isFaded = hovered != null && !isHovered;
          return (
            <g
              key={`bars-${d.phase}`}
              style={{ opacity: isFaded ? 0.35 : 1 }}
              className="transition-opacity"
            >
              {visible.duration_s && (
                <rect
                  x={cx - barW - barGap / 2}
                  y={barTop(d.duration_s, maxes.duration_s)}
                  width={barW}
                  height={barHeight(d.duration_s, maxes.duration_s)}
                  rx={1}
                  className="fill-primary"
                />
              )}
              {visible.num_turns && (
                <rect
                  x={cx + barGap / 2}
                  y={barTop(d.num_turns, maxes.num_turns)}
                  width={barW}
                  height={barHeight(d.num_turns, maxes.num_turns)}
                  rx={1}
                  className="fill-primary-300"
                />
              )}
            </g>
          );
        })}

        {visible.input_tokens && tokensMax > 0 && (
          <g>
            <polyline
              points={inputLinePoints}
              fill="none"
              strokeWidth="1.5"
              className={STROKE_CLASS[inputTokensColor]}
            />
            {data.map((d, i) => {
              const isFaded = hovered != null && hovered !== d.phase;
              return (
                <circle
                  key={`pin-${d.phase}`}
                  cx={xCenter(i)}
                  cy={lineY(d.input_tokens)}
                  r={3}
                  strokeWidth="1.5"
                  className={`${FILL_CLASS[inputTokensColor]} stroke-default-50 transition-opacity`}
                  style={{ opacity: isFaded ? 0.35 : 1 }}
                />
              );
            })}
          </g>
        )}

        {visible.output_tokens && tokensMax > 0 && (
          <g>
            <polyline
              points={outputLinePoints}
              fill="none"
              strokeWidth="1.5"
              className={STROKE_CLASS[outputTokensColor]}
            />
            {data.map((d, i) => {
              const isFaded = hovered != null && hovered !== d.phase;
              return (
                <circle
                  key={`pout-${d.phase}`}
                  cx={xCenter(i)}
                  cy={lineY(d.output_tokens)}
                  r={3}
                  strokeWidth="1.5"
                  className={`${FILL_CLASS[outputTokensColor]} stroke-default-50 transition-opacity`}
                  style={{ opacity: isFaded ? 0.35 : 1 }}
                />
              );
            })}
          </g>
        )}

        {data.map((d, i) => (
          <text
            key={`xl-${d.phase}`}
            x={xCenter(i)}
            y={H - PAD_B + 12}
            textAnchor="middle"
            className="text-[9px] fill-default-600"
          >
            {d.label}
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
        {data.map((d) => (
          <Tooltip
            key={`hover-${d.phase}`}
            content={buildTooltip(d)}
            classNames={CHART_TOOLTIP_CLASSES}
            placement="top"
            delay={150}
            closeDelay={50}
          >
            <div
              className="flex-1 cursor-default"
              onMouseEnter={() => setHovered(d.phase)}
              onMouseLeave={() => setHovered(null)}
            />
          </Tooltip>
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
