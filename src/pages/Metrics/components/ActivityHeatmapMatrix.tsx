import { useState } from "react";
import type {
  ActivityHeatmap,
  ActivityHeatmapCell,
  ActivityHeatmapDevBreakdown,
} from "../../../api/types";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { HEATMAP_SCALE, heatmapColor } from "../utils/heatmapColor";
import { HeatmapDevChips } from "./HeatmapDevChips";
import { StatCard } from "../../../components/StatCard";

/** Labels Lun..Dom matching `dow` 0..6 ISO (decisión congelada #2). */
const DAY_LABELS_SHORT = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const DAY_LABELS_LONG = [
  "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo",
];

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const DAYS = Array.from({ length: 7 }, (_, d) => d);

export interface ActivityHeatmapMatrixProps {
  data: ActivityHeatmap;
  /** Modo compacto para mini-heatmaps por dev: oculta StatCards y marginals.
   *  Default false. */
  compact?: boolean;
}

/** Matriz 7×24 (Lun..Dom × 0..23) con tooltips por celda, escala log de
 *  opacity sobre `bg-primary`. En modo full incluye StatCards arriba y
 *  barras de marginals abajo. */
export function ActivityHeatmapMatrix({
  data, compact = false,
}: ActivityHeatmapMatrixProps) {
  const [hoveredDev, setHoveredDev] = useState<
    ActivityHeatmapDevBreakdown | null
  >(null);

  const cellMap = buildCellMap(data.cells);
  const maxCount = data.cells.reduce((m, c) => (c.count > m ? c.count : m), 0);
  const devCellMap = hoveredDev ? buildCellMap(hoveredDev.cells) : null;

  if (data.cells.length === 0) {
    return (
      <p className="text-default-500 text-sm">
        Sin actividad registrada en el rango.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {!compact && <HeatmapStatRow data={data} />}

      {!compact && (
        <HeatmapDevChips
          devs={data.by_dev}
          hovered={hoveredDev}
          onHoverDev={setHoveredDev}
        />
      )}

      <div className="overflow-x-auto">
        <div
          className="grid gap-px min-w-[640px]"
          style={{ gridTemplateColumns: "auto repeat(24, minmax(0, 1fr))" }}
        >
          {/* Fila 0: header de horas */}
          <div />
          {HOURS.map((h) => (
            <div
              key={`h-${h}`}
              className="text-[10px] text-default-400 text-center py-1"
            >
              {h % 3 === 0 ? h : ""}
            </div>
          ))}

          {/* 7 filas: una por día */}
          {DAYS.map((d) => (
            <DayRow
              key={`d-${d}`}
              dow={d}
              cellMap={cellMap}
              max={maxCount}
              compact={compact}
              highlightDev={hoveredDev}
              devCellMap={devCellMap}
            />
          ))}
        </div>
      </div>

      {!compact && (
        <HeatmapMarginals data={data} highlightDev={hoveredDev} />
      )}
      {!compact && <HeatmapLegend max={maxCount} />}
    </div>
  );
}

function DayRow({
  dow, cellMap, max, compact, highlightDev, devCellMap,
}: {
  dow: number;
  cellMap: Map<string, number>;
  max: number;
  compact: boolean;
  highlightDev: ActivityHeatmapDevBreakdown | null;
  devCellMap: Map<string, number> | null;
}) {
  return (
    <>
      <div
        className={
          "text-xs text-default-500 pr-2 flex items-center "
          + (compact ? "py-0.5" : "py-1")
        }
      >
        {DAY_LABELS_SHORT[dow]}
      </div>
      {HOURS.map((h) => {
        const count = cellMap.get(`${dow},${h}`) ?? 0;
        const devCount = devCellMap?.get(`${dow},${h}`) ?? 0;
        const isDim = devCellMap != null && devCount === 0;
        const cellClass = heatmapColor(count, max);
        const eventosLabel = count === 1 ? "evento" : "eventos";
        const tooltipText = highlightDev
          ? `${highlightDev.name || highlightDev.email} · ${DAY_LABELS_LONG[dow]} · ${pad2(h)}:00 — ${devCount} de ${count} ${eventosLabel}`
          : `${DAY_LABELS_LONG[dow]} · ${pad2(h)}:00 — ${count} ${eventosLabel}`;
        const cellHeight = compact ? "h-3" : "h-6";
        const dimClass = isDim ? "opacity-20" : "";
        return (
          <AppTooltip
            key={`c-${dow}-${h}`}
            variant="action"
            title={tooltipText}
            placement="top"
          >
            <div
              role="img"
              aria-label={tooltipText}
              className={`${cellHeight} ${cellClass} ${dimClass} rounded-sm transition-opacity`}
            />
          </AppTooltip>
        );
      })}
    </>
  );
}

function HeatmapStatRow({ data }: { data: ActivityHeatmap }) {
  const topBucket = data.top_buckets?.[0] ?? null;
  const topDow = pickTopDow(data.marginals?.by_dow ?? []);

  return (
    <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4">
      <div className="col-span-4 md:col-span-4 xl:col-span-4">
        <StatCard
          label="Total de eventos"
          value={data.total_events}
          description={`Rango ${data.since} → ${data.until} · TZ ${data.tz}`}
        />
      </div>
      <div className="col-span-4 md:col-span-4 xl:col-span-4">
        <StatCard
          label="Franja más activa"
          value={
            topBucket
              ? `${DAY_LABELS_SHORT[topBucket.dow]} · ${pad2(topBucket.hour)}:00`
              : "Sin datos para resaltar"
          }
          description={
            topBucket
              ? `${topBucket.count} ${topBucket.count === 1 ? "evento" : "eventos"} en esa hora`
              : undefined
          }
        />
      </div>
      <div className="col-span-4 md:col-span-8 xl:col-span-4">
        <StatCard
          label="Día más activo"
          value={
            topDow != null
              ? DAY_LABELS_LONG[topDow.dow]
              : "Sin datos para resaltar"
          }
          description={
            topDow != null
              ? `${topDow.count} ${topDow.count === 1 ? "evento" : "eventos"} acumulados`
              : undefined
          }
        />
      </div>
    </div>
  );
}

function HeatmapMarginals({
  data, highlightDev,
}: {
  data: ActivityHeatmap;
  highlightDev: ActivityHeatmapDevBreakdown | null;
}) {
  const byDow = data.marginals?.by_dow ?? [];
  const byHour = data.marginals?.by_hour ?? [];
  const maxDow = byDow.reduce((m, x) => (x.count > m ? x.count : m), 0);
  const maxHour = byHour.reduce((m, x) => (x.count > m ? x.count : m), 0);

  const devByDow = new Map<number, number>();
  const devByHour = new Map<number, number>();
  if (highlightDev) {
    for (const c of highlightDev.cells) {
      devByDow.set(c.dow, (devByDow.get(c.dow) ?? 0) + c.count);
      devByHour.set(c.hour, (devByHour.get(c.hour) ?? 0) + c.count);
    }
  }

  const trackClass = highlightDev ? "bg-primary/10" : "bg-primary/30";
  const devName = highlightDev?.name || highlightDev?.email || "";

  return (
    <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6">
      <div className="col-span-4 md:col-span-4 xl:col-span-6">
        <p className="text-xs font-semibold text-default-500 uppercase mb-2">
          Totales por día
        </p>
        <div className="space-y-1">
          {DAYS.map((d) => {
            const entry = byDow.find((x) => x.dow === d);
            const count = entry?.count ?? 0;
            const devCount = devByDow.get(d) ?? 0;
            const pct = maxDow > 0 ? (count / maxDow) * 100 : 0;
            const devPct = maxDow > 0 ? (devCount / maxDow) * 100 : 0;
            return (
              <div key={`mdow-${d}`} className="flex items-center gap-2">
                <span className="text-xs text-default-500 w-10">
                  {DAY_LABELS_SHORT[d]}
                </span>
                <div className="flex-1 h-3 bg-default-100 rounded-sm overflow-hidden relative">
                  <div
                    className={`h-full ${trackClass}`}
                    style={{ width: `${pct}%` }}
                  />
                  {highlightDev && (
                    <div
                      className="h-full bg-primary/70 absolute inset-y-0 left-0"
                      style={{ width: `${devPct}%` }}
                    />
                  )}
                </div>
                <span className="text-xs text-default-500 w-16 text-right tabular-nums">
                  {highlightDev ? `${devCount} / ${count}` : count}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="col-span-4 md:col-span-4 xl:col-span-6">
        <p className="text-xs font-semibold text-default-500 uppercase mb-2">
          Totales por hora
        </p>
        <div className="flex items-end gap-px h-24">
          {HOURS.map((h) => {
            const entry = byHour.find((x) => x.hour === h);
            const count = entry?.count ?? 0;
            const devCount = devByHour.get(h) ?? 0;
            const pct = maxHour > 0 ? (count / maxHour) * 100 : 0;
            const devPct = maxHour > 0 ? (devCount / maxHour) * 100 : 0;
            const eventosLabel = count === 1 ? "evento" : "eventos";
            const tooltip = highlightDev
              ? `${devName} · ${pad2(h)}:00 — ${devCount} de ${count} ${eventosLabel}`
              : `${pad2(h)}:00 — ${count} ${eventosLabel}`;
            return (
              <AppTooltip
                key={`mhour-${h}`}
                variant="action"
                title={tooltip}
                placement="top"
              >
                <div className="flex-1 flex flex-col justify-end h-full relative">
                  <div
                    className={`${trackClass} rounded-sm`}
                    style={{ height: `${pct}%`, minHeight: count > 0 ? 2 : 0 }}
                  />
                  {highlightDev && (
                    <div
                      className="bg-primary/70 rounded-sm absolute inset-x-0 bottom-0"
                      style={{
                        height: `${devPct}%`,
                        minHeight: devCount > 0 ? 2 : 0,
                      }}
                    />
                  )}
                </div>
              </AppTooltip>
            );
          })}
        </div>
        <div className="flex justify-between text-[10px] text-default-400 mt-1">
          <span>00</span>
          <span>06</span>
          <span>12</span>
          <span>18</span>
          <span>23</span>
        </div>
      </div>
    </div>
  );
}

function HeatmapLegend({ max }: { max: number }) {
  return (
    <div className="flex items-center gap-2 text-xs text-default-500">
      <span>Menos</span>
      {HEATMAP_SCALE.map((cls, i) => (
        <span key={`leg-${i}`} className={`inline-block h-3 w-5 rounded-sm ${cls}`} />
      ))}
      <span>Más</span>
      <span className="ml-2 text-default-400">(máx: {max})</span>
    </div>
  );
}

function buildCellMap(cells: ActivityHeatmapCell[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const c of cells) {
    if (!c) continue;
    m.set(`${c.dow},${c.hour}`, c.count);
  }
  return m;
}

function pickTopDow(
  by_dow: { dow: number; count: number }[],
): { dow: number; count: number } | null {
  if (by_dow.length === 0) return null;
  let best = by_dow[0];
  for (const e of by_dow) {
    if (e.count > best.count) best = e;
  }
  return best;
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}
