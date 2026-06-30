import { Tooltip } from "@heroui/tooltip";
import { useMemo, useState } from "react";
import type { FixJobCostSummary } from "../api/types";
import { formatUsd } from "../pages/Metrics/utils/formatDuration";
import { CHART_TOOLTIP_CLASSES, ChartTooltipCard } from "./ChartTooltipCard";

const TOKEN_FMT = new Intl.NumberFormat("es-AR");

// Mapeo phase → token HeroUI. Mantiene el código de color que usan el pipeline
// y los chips: triage=secondary, fixer=primary, V*=warning con shades para
// distinguir V1/V2/V3 entre sí dentro de la torta.
const PHASE_FILL: Record<string, string> = {
  triage: "fill-secondary",
  fixer: "fill-primary",
  v1: "fill-warning",
  v2: "fill-warning-400",
  v3: "fill-warning-300",
  verify_diff: "fill-warning",
  verify_e2e: "fill-warning-400",
  verify_security: "fill-warning-300",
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

interface Slice {
  phase: string;
  label: string;
  fill: string;
  bg: string;
  cost: number;
  count: number;
  pct: number;
  startAngle: number;
  endAngle: number;
  midAngle: number;
}

function polarToCartesian(cx: number, cy: number, r: number, angleRad: number) {
  return {
    x: cx + r * Math.cos(angleRad),
    y: cy + r * Math.sin(angleRad),
  };
}

// Path SVG de un segmento de dona (anillo entre rInner y rOuter), entre
// startAngle y endAngle (rad, 0 = derecha; -PI/2 = arriba).
function describeArc(
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number,
  startAngle: number,
  endAngle: number,
): string {
  const start = polarToCartesian(cx, cy, rOuter, startAngle);
  const end = polarToCartesian(cx, cy, rOuter, endAngle);
  const startInner = polarToCartesian(cx, cy, rInner, endAngle);
  const endInner = polarToCartesian(cx, cy, rInner, startAngle);
  const largeArcFlag = endAngle - startAngle > Math.PI ? 1 : 0;
  return [
    "M", start.x, start.y,
    "A", rOuter, rOuter, 0, largeArcFlag, 1, end.x, end.y,
    "L", startInner.x, startInner.y,
    "A", rInner, rInner, 0, largeArcFlag, 0, endInner.x, endInner.y,
    "Z",
  ].join(" ");
}

export interface FixJobCostDonutProps {
  summary: FixJobCostSummary;
  /** Si está, el componente se vuelve controlled: el highlight de rebanada
   *  viene del consumidor. Si no, mantiene estado interno y se comporta como
   *  antes (donut standalone). */
  hoveredPhase?: string | null;
  /** Callback que el donut dispara en mouseenter/mouseleave de rebanadas y
   *  legend rows. El consumidor puede usarlo para sincronizar highlight con
   *  otros charts/listas. */
  onHoverPhase?: (phase: string | null) => void;
}

/** Gráfico de dona del desglose de costo por fase del bot. Hover en una rebanada
 *  resalta la rebanada y el row correspondiente del legend, y muestra un
 *  callout flotante con el costo absoluto, porcentaje y cantidad de runs. */
export function FixJobCostDonut({
  summary, hoveredPhase, onHoverPhase,
}: FixJobCostDonutProps) {
  const [internalHovered, setInternalHovered] = useState<string | null>(null);
  const isControlled = hoveredPhase !== undefined;
  const hovered = isControlled ? hoveredPhase : internalHovered;
  const setHovered = (v: string | null) => {
    if (!isControlled) setInternalHovered(v);
    onHoverPhase?.(v);
  };

  const slices = useMemo<Slice[]>(() => {
    const entries = Object.entries(summary.by_phase ?? {})
      .filter(([, v]) => v && Number.isFinite(v.cost_usd) && v.cost_usd > 0);
    const total = entries.reduce((acc, [, v]) => acc + v.cost_usd, 0);
    if (total <= 0) return [];
    let cursor = -Math.PI / 2;
    return entries.map(([phase, entry]) => {
      const pct = entry.cost_usd / total;
      const sweep = pct * 2 * Math.PI;
      const startAngle = cursor;
      const endAngle = cursor + sweep;
      cursor = endAngle;
      return {
        phase,
        label: PHASE_LABEL[phase] ?? phase,
        fill: PHASE_FILL[phase] ?? "fill-default-300",
        bg: PHASE_BG[phase] ?? "bg-default-300",
        cost: entry.cost_usd,
        count: entry.count,
        pct: pct * 100,
        startAngle,
        endAngle,
        midAngle: (startAngle + endAngle) / 2,
      };
    });
  }, [summary]);

  if (slices.length === 0) {
    return null;
  }

  const size = 140;
  const cx = size / 2;
  const cy = size / 2;
  const rOuter = 64;
  const rInner = 40;
  const hoveredSlice = slices.find((s) => s.phase === hovered) ?? null;

  return (
    <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6 items-center">
      <div className="col-span-4 md:col-span-4 xl:col-span-5 flex justify-center">
        <div className="relative">
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            role="img"
            aria-label="Distribución de costo por fase del bot"
          >
            {slices.map((s) => {
              const isHovered = hovered === s.phase;
              const isFaded = hovered != null && !isHovered;
              const path = describeArc(
                cx,
                cy,
                rOuter,
                rInner,
                s.startAngle,
                s.endAngle,
              );
              return (
                <Tooltip
                  key={s.phase}
                  content={
                    <ChartTooltipCard
                      title={s.label}
                      subtitle={`${s.count} run${s.count === 1 ? "" : "s"}`}
                      rows={[
                        {
                          label: "Costo",
                          value: formatUsd(s.cost),
                          color: s.bg,
                        },
                        {
                          label: "Participación",
                          value: `${s.pct.toFixed(1)}%`,
                        },
                      ]}
                    />
                  }
                  classNames={CHART_TOOLTIP_CLASSES}
                  placement="top"
                  delay={150}
                  closeDelay={50}
                >
                  <path
                    d={path}
                    className={`${s.fill} cursor-pointer transition-all`}
                    style={{
                      opacity: isFaded ? 0.35 : 1,
                      transform: isHovered ? "scale(1.03)" : "scale(1)",
                      transformOrigin: `${cx}px ${cy}px`,
                    }}
                    onMouseEnter={() => setHovered(s.phase)}
                    onMouseLeave={() => setHovered(null)}
                    onFocus={() => setHovered(s.phase)}
                    onBlur={() => setHovered(null)}
                    tabIndex={0}
                    aria-label={`${s.label}: ${formatUsd(s.cost)} (${s.pct.toFixed(1)}%)`}
                  />
                </Tooltip>
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
            {hoveredSlice ? (
              <>
                <span className="text-[9px] uppercase tracking-wide text-default-500">
                  {hoveredSlice.label}
                </span>
                <span className="text-xs font-semibold text-foreground">
                  {formatUsd(hoveredSlice.cost)}
                </span>
                <span className="text-[10px] text-default-500">
                  {hoveredSlice.pct.toFixed(1)}%
                </span>
              </>
            ) : (
              <>
                <span className="text-[9px] uppercase tracking-wide text-default-500">
                  Costo total
                </span>
                <span className="text-sm font-semibold text-foreground">
                  {formatUsd(summary.total_cost_usd)}
                </span>
                <span className="text-[9px] text-default-400">
                  {slices.length} fase{slices.length === 1 ? "" : "s"}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="col-span-4 md:col-span-4 xl:col-span-7 space-y-2">
        <ul className="space-y-1">
          {slices.map((s) => {
            const isHovered = hovered === s.phase;
            return (
              <li
                key={s.phase}
                onMouseEnter={() => setHovered(s.phase)}
                onMouseLeave={() => setHovered(null)}
                className={`flex items-center gap-2 rounded-md px-2 py-0.5 transition-colors cursor-default ${
                  isHovered ? "bg-default-100" : ""
                }`}
              >
                <span
                  className={`inline-block w-3 h-3 rounded-sm flex-shrink-0 ${s.bg}`}
                  aria-hidden
                />
                <span className="text-xs font-medium text-default-700 flex-1 truncate">
                  {s.label}
                </span>
                <span className="text-[11px] text-default-500 tabular-nums">
                  {s.count} run{s.count === 1 ? "" : "s"}
                </span>
                <span className="text-[11px] text-default-500 tabular-nums w-12 text-right">
                  {s.pct.toFixed(1)}%
                </span>
                <span className="text-xs text-default-700 w-16 text-right tabular-nums font-medium">
                  {formatUsd(s.cost)}
                </span>
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-xs text-default-500 pt-2 border-t border-default-200">
          <span>
            <span className="text-default-400">Entrada:</span>{" "}
            {TOKEN_FMT.format(summary.total_input_tokens)} tok
          </span>
          <span>
            <span className="text-default-400">Salida:</span>{" "}
            {TOKEN_FMT.format(summary.total_output_tokens)} tok
          </span>
        </div>
      </div>
    </div>
  );
}
