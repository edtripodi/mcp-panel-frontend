import { useState } from "react";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";
import { formatUsd } from "../../../../../lib/formatDuration";
import type { PipelineCostSlice } from "../types/pipelineRunModel";
import type { CostPalette } from "../utils/pipelineCostPalette";

const NUM_FMT = new Intl.NumberFormat("es-AR");

function polarToCartesian(cx: number, cy: number, r: number, a: number) {
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
}

function describeArc(
  cx: number, cy: number, rOuter: number, rInner: number,
  startAngle: number, endAngle: number,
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

interface Props {
  slices: PipelineCostSlice[];
  palette: CostPalette;
  /** Total del centro. Se pasa explícito porque el total oficial es
   *  `totals.cost_usd` y **no tiene por qué** coincidir con la suma de las
   *  rebanadas: los desgloses salen de otra query sobre `phase_exec`. */
  totalUsd: number;
  countLabel: string;
  ariaLabel: string;
}

/** Dona de costo con legend, genérica sobre la dimensión.
 *
 *  Es `FixJobCostDonut` abierto por extensión (OCP): aquel hardcodea
 *  `PHASE_FILL`/`PHASE_BG`/`PHASE_LABEL` para el set fijo del fixer
 *  (`triage`/`fixer`/`v1..v3`), que no sirve para claves dinámicas como los
 *  slugs de servicio. Acá el color entra por la prop `palette` y la etiqueta
 *  viene resuelta en la slice.
 *
 *  ⚠ **Diferencia deliberada con `FixJobCostDonut`: las entradas en US$0 NO se
 *  filtran.** Aquel hace `.filter(v.cost_usd > 0)`; acá `mcp` aparece con
 *  `cost_usd: 0` por ser auto-consumido, y si desapareciera de la legend un
 *  service real se esfumaría de la vista y se leería como bug de datos. No
 *  genera arco (no puede: barrería 0 radianes) pero sí fila en la legend, con
 *  su leyenda de por qué está en cero. */
export function PipelineCostDonut({
  slices, palette, totalUsd, countLabel, ariaLabel,
}: Props) {
  const [hovered, setHovered] = useState<string | null>(null);

  if (slices.length === 0) {
    return (
      <p className="text-xs text-default-400">Sin datos para este período.</p>
    );
  }

  const arcTotal = slices.reduce((acc, s) => acc + Math.max(0, s.costUsd), 0);
  let cursor = -Math.PI / 2;
  const arcs = slices.map((s, i) => {
    const entry = palette(s.key, i);
    const sweep = arcTotal > 0 ? (Math.max(0, s.costUsd) / arcTotal) * 2 * Math.PI : 0;
    const startAngle = cursor;
    const endAngle = cursor + sweep;
    cursor = endAngle;
    return { slice: s, entry, startAngle, endAngle, hasArc: sweep > 0 };
  });

  const size = 150;
  const cx = size / 2;
  const cy = size / 2;
  const rOuter = 68;
  const rInner = 43;
  const hoveredArc = arcs.find((a) => a.slice.key === hovered) ?? null;

  return (
    <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 items-center">
      <div className="col-span-4 md:col-span-3 xl:col-span-5 flex justify-center">
        <div className="relative">
          <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={ariaLabel}>
            {arcs.map((a) => {
              if (!a.hasArc) return null;
              const isHovered = hovered === a.slice.key;
              const isFaded = hovered != null && !isHovered;
              return (
                <AppTooltip
                  key={a.slice.key}
                  variant="dense"
                  title={a.slice.label}
                  subtitle={`${NUM_FMT.format(a.slice.count)} ${countLabel}`}
                  rows={[
                    { label: "Costo", value: formatUsd(a.slice.costUsd), color: a.entry.bg },
                    { label: "Participación", value: `${a.slice.pct.toFixed(1)}%` },
                    { label: "Promedio", value: formatUsd(a.slice.avgCostPerUnit) },
                  ]}
                  placement="top"
                >
                  <path
                    d={describeArc(cx, cy, rOuter, rInner, a.startAngle, a.endAngle)}
                    className={`${a.entry.fill} cursor-pointer transition-all`}
                    style={{
                      opacity: isFaded ? 0.35 : 1,
                      transform: isHovered ? "scale(1.03)" : "scale(1)",
                      transformOrigin: `${cx}px ${cy}px`,
                    }}
                    onMouseEnter={() => setHovered(a.slice.key)}
                    onMouseLeave={() => setHovered(null)}
                    onFocus={() => setHovered(a.slice.key)}
                    onBlur={() => setHovered(null)}
                    tabIndex={0}
                    aria-label={`${a.slice.label}: ${formatUsd(a.slice.costUsd)} (${a.slice.pct.toFixed(1)}%)`}
                  />
                </AppTooltip>
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
            {hoveredArc ? (
              <>
                <span className="text-[9px] uppercase tracking-wide text-default-500">
                  {hoveredArc.slice.label}
                </span>
                <span className="text-xs font-semibold text-foreground">
                  {formatUsd(hoveredArc.slice.costUsd)}
                </span>
                <span className="text-[10px] text-default-500">
                  {hoveredArc.slice.pct.toFixed(1)}%
                </span>
              </>
            ) : (
              <>
                <span className="text-[9px] uppercase tracking-wide text-default-500">
                  Costo total
                </span>
                <span className="text-sm font-semibold text-foreground">
                  {formatUsd(totalUsd)}
                </span>
                <span className="text-[9px] text-default-400">
                  {slices.length} {slices.length === 1 ? "origen" : "orígenes"}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="col-span-4 md:col-span-5 xl:col-span-7">
        <ul className="space-y-1">
          {arcs.map((a) => {
            const isHovered = hovered === a.slice.key;
            return (
              <li
                key={a.slice.key}
                onMouseEnter={() => setHovered(a.slice.key)}
                onMouseLeave={() => setHovered(null)}
                className={`flex items-center gap-2 rounded-md px-2 py-0.5 transition-colors cursor-default ${
                  isHovered ? "bg-default-100" : ""
                }`}
              >
                <span
                  className={`inline-block w-3 h-3 rounded-sm flex-shrink-0 ${a.entry.bg} ${
                    a.hasArc ? "" : "opacity-40"
                  }`}
                  aria-hidden
                />
                <span className="text-xs font-medium text-default-700 flex-1 truncate">
                  {a.slice.label}
                  {!a.hasArc && (
                    <span className="text-default-400 font-normal">
                      {" "}
                      · sin costo
                    </span>
                  )}
                </span>
                <span className="text-[11px] text-default-500 tabular-nums">
                  {NUM_FMT.format(a.slice.count)}
                </span>
                <span className="text-[11px] text-default-500 tabular-nums w-11 text-right">
                  {a.slice.pct.toFixed(1)}%
                </span>
                <span className="text-xs text-default-700 w-16 text-right tabular-nums font-medium">
                  {formatUsd(a.slice.costUsd)}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
