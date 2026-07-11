import { Tooltip } from "@heroui/tooltip";
import { useMemo, useState } from "react";
import { CHART_TOOLTIP_CLASSES, ChartTooltipCard } from "../../../../../components/ChartTooltipCard";
import { formatBytes, type NormalizedSample } from "../../../utils/parseStats";
import type { ResourceMetric } from "./resourceMetric";
import { METRIC_LABEL } from "./resourceMetric";

export interface ContainerResourcesLineChartProps {
  /** Muestras ya normalizadas — filtradas al validator activo por el shell. */
  samples: NormalizedSample[];
  /** Lista de containers presentes (orden estable). */
  containers: string[];
  /** Métrica activa. */
  metric: ResourceMetric;
  /** Container destacado por el hover strip. `null` = todos con opacidad plena. */
  hoveredContainer: string | null;
}

const WIDTH = 720;
const HEIGHT = 260;
const PAD_L = 56;
const PAD_R = 12;
const PAD_T = 12;
const PAD_B = 32;

// Tokens semánticos por índice de container — clases estáticas para Tailwind
// purge. Rota si hay >5 containers (poco frecuente en el contexto docker).
const STROKE_COLORS = [
  "stroke-primary",
  "stroke-warning",
  "stroke-success",
  "stroke-secondary",
  "stroke-danger",
];
const FILL_SWATCH = [
  "bg-primary", "bg-warning", "bg-success", "bg-secondary", "bg-danger",
];

/** Line chart hand-rolled sobre `stats.samples`. Una línea por container.
 *  Ejes: X = tiempo (`t` en segundos), Y = valor de la métrica activa. Sin
 *  libs — SVG + Tailwind. El hover del container-strip destaca una línea
 *  con stroke más grueso y atenúa las demás. */
export function ContainerResourcesLineChart({
  samples, containers, metric, hoveredContainer,
}: ContainerResourcesLineChartProps) {
  const getValue = metricGetter(metric);
  const isBytes = metric !== "cpu";

  const seriesByContainer = useMemo(() => {
    const map = new Map<string, { t: number; v: number }[]>();
    for (const c of containers) map.set(c, []);
    for (const s of samples) {
      const v = getValue(s);
      if (!Number.isFinite(v)) continue;
      map.get(s.container)?.push({ t: s.t, v });
    }
    for (const arr of map.values()) arr.sort((a, b) => a.t - b.t);
    return map;
  }, [samples, containers, getValue]);

  const { tMin, tMax, vMin, vMax } = useMemo(() => {
    let tMin = Infinity; let tMax = -Infinity;
    let vMin = Infinity; let vMax = -Infinity;
    for (const arr of seriesByContainer.values()) {
      for (const p of arr) {
        if (p.t < tMin) tMin = p.t;
        if (p.t > tMax) tMax = p.t;
        if (p.v < vMin) vMin = p.v;
        if (p.v > vMax) vMax = p.v;
      }
    }
    if (!Number.isFinite(tMin) || !Number.isFinite(vMin)) {
      return { tMin: 0, tMax: 1, vMin: 0, vMax: 1 };
    }
    // Bumps para no clipear las líneas contra los bordes.
    const vPad = (vMax - vMin) * 0.1 || 1;
    return { tMin, tMax, vMin: Math.max(0, vMin - vPad), vMax: vMax + vPad };
  }, [seriesByContainer]);

  const xScale = (t: number) => {
    if (tMax === tMin) return PAD_L;
    return PAD_L + ((t - tMin) / (tMax - tMin)) * (WIDTH - PAD_L - PAD_R);
  };
  const yScale = (v: number) => {
    if (vMax === vMin) return HEIGHT - PAD_B;
    return HEIGHT - PAD_B - ((v - vMin) / (vMax - vMin)) * (HEIGHT - PAD_T - PAD_B);
  };

  // Ticks del eje Y — 4 niveles.
  const yTicks = useMemo(() => {
    const ticks: number[] = [];
    for (let i = 0; i <= 4; i++) {
      ticks.push(vMin + (i / 4) * (vMax - vMin));
    }
    return ticks;
  }, [vMin, vMax]);

  const totalSamples = samples.length;
  if (totalSamples === 0) {
    return (
      <p className="p-3 text-sm text-default-500 italic">
        Sin muestras válidas para esta métrica.
      </p>
    );
  }

  return (
    <div className="w-full overflow-x-auto">
      <svg
        width={WIDTH}
        height={HEIGHT}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`Evolución de ${METRIC_LABEL[metric]} por contenedor`}
      >
        {/* Ejes de fondo */}
        <line
          x1={PAD_L} y1={PAD_T}
          x2={PAD_L} y2={HEIGHT - PAD_B}
          className="stroke-divider" strokeWidth={1}
        />
        <line
          x1={PAD_L} y1={HEIGHT - PAD_B}
          x2={WIDTH - PAD_R} y2={HEIGHT - PAD_B}
          className="stroke-divider" strokeWidth={1}
        />

        {/* Grilla horizontal y labels de Y */}
        {yTicks.map((v, i) => (
          <g key={`ytick-${i}`}>
            <line
              x1={PAD_L}
              y1={yScale(v)}
              x2={WIDTH - PAD_R}
              y2={yScale(v)}
              className="stroke-default-100" strokeWidth={1}
            />
            <text
              x={PAD_L - 6}
              y={yScale(v)}
              textAnchor="end"
              dominantBaseline="middle"
              className="fill-default-500 text-[10px] tabular-nums"
            >
              {formatValue(v, isBytes)}
            </text>
          </g>
        ))}

        {/* Labels del eje X — tMin y tMax */}
        <text
          x={PAD_L}
          y={HEIGHT - PAD_B + 16}
          className="fill-default-500 text-[10px] tabular-nums"
        >
          {tMin.toFixed(0)}s
        </text>
        <text
          x={WIDTH - PAD_R}
          y={HEIGHT - PAD_B + 16}
          textAnchor="end"
          className="fill-default-500 text-[10px] tabular-nums"
        >
          {tMax.toFixed(0)}s
        </text>

        {/* Líneas por container */}
        {containers.map((c, idx) => {
          const points = seriesByContainer.get(c) ?? [];
          if (points.length < 2) return null;
          const strokeCls = STROKE_COLORS[idx % STROKE_COLORS.length];
          const isDim = hoveredContainer !== null && hoveredContainer !== c;
          const isFocus = hoveredContainer === c;
          const opacity = isDim ? 0.25 : 1;
          const strokeWidth = isFocus ? 2.5 : 1.5;
          const d = points
            .map((p, i) => `${i === 0 ? "M" : "L"} ${xScale(p.t)} ${yScale(p.v)}`)
            .join(" ");
          return (
            <path
              key={c}
              d={d}
              fill="none"
              className={`${strokeCls} transition-all`}
              strokeWidth={strokeWidth}
              strokeLinejoin="round"
              strokeLinecap="round"
              opacity={opacity}
            />
          );
        })}

        {/* Tooltip anchor "punto" = último sample de cada container (útil para
             ver el valor final al pasar el mouse cerca del extremo). */}
        {containers.map((c, idx) => {
          const points = seriesByContainer.get(c) ?? [];
          const last = points[points.length - 1];
          if (!last) return null;
          const isDim = hoveredContainer !== null && hoveredContainer !== c;
          const swatch = FILL_SWATCH[idx % FILL_SWATCH.length];
          const tooltipContent = (
            <ChartTooltipCard
              title={c}
              subtitle={METRIC_LABEL[metric]}
              rows={[
                {
                  label: "último", value: formatValue(last.v, isBytes),
                  color: swatch, swatchShape: "line",
                },
                {
                  label: "t final", value: `${last.t.toFixed(0)}s`,
                },
              ]}
            />
          );
          return (
            <Tooltip
              key={`p-${c}`}
              content={tooltipContent}
              classNames={CHART_TOOLTIP_CLASSES}
            >
              <circle
                cx={xScale(last.t)}
                cy={yScale(last.v)}
                r={4}
                className={swatch + " transition-opacity"}
                opacity={isDim ? 0.25 : 1}
              />
            </Tooltip>
          );
        })}
      </svg>
    </div>
  );
}

/** Color-swatches para consumidores externos (strip). Se exportan para que
 *  el strip y el chart no diverjan en la asignación de color por índice. */
export const CONTAINER_SWATCHES = FILL_SWATCH;

function metricGetter(m: ResourceMetric): (s: NormalizedSample) => number {
  switch (m) {
    case "mem": return (s) => s.memBytes;
    case "cpu": return (s) => s.cpuPct;
    case "netIn": return (s) => s.netInBytes;
    case "netOut": return (s) => s.netOutBytes;
    case "blockRead": return (s) => s.blockReadBytes;
  }
}

function formatValue(v: number, isBytes: boolean): string {
  if (!Number.isFinite(v)) return "—";
  if (isBytes) return formatBytes(v);
  return `${v.toFixed(2)}%`;
}
