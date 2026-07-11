import type { NormalizedSample } from "../../../utils/parseStats";
import { formatBytes } from "../../../utils/parseStats";
import type { ResourceMetric } from "./resourceMetric";

export interface ResourceStatCardsProps {
  samples: NormalizedSample[];
  containers: string[];
  metric: ResourceMetric;
}

/** Cards con agregados por contenedor: peak, avg, delta (last - first) para
 *  la métrica seleccionada. Fijos — no reaccionan al hover del chart
 *  (patrón §14 del proyecto: strip interactivo destaca; cards quedan
 *  ancladas al agregado). */
export function ResourceStatCards({
  samples, containers, metric,
}: ResourceStatCardsProps) {
  const getValue = metricGetter(metric);
  const isBytes = metric !== "cpu";
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
      {containers.map((c) => {
        const series = samples
          .filter((s) => s.container === c)
          .map((s) => getValue(s))
          .filter((v) => Number.isFinite(v));
        if (series.length === 0) {
          return (
            <div
              key={c}
              className="rounded-md border border-divider p-2 text-xs"
            >
              <div className="font-mono text-default-500 truncate">{c}</div>
              <div className="text-default-400 italic">sin muestras</div>
            </div>
          );
        }
        const peak = Math.max(...series);
        const avg = series.reduce((a, b) => a + b, 0) / series.length;
        const delta = series[series.length - 1] - series[0];
        return (
          <div
            key={c}
            className="rounded-md border border-divider p-2 text-xs space-y-1"
          >
            <div className="font-mono text-default-700 truncate" title={c}>
              {c}
            </div>
            <div className="grid grid-cols-3 gap-1 tabular-nums">
              <div>
                <div className="text-[10px] uppercase text-default-400">peak</div>
                <div className="font-medium">{fmt(peak, isBytes)}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-default-400">avg</div>
                <div className="font-medium">{fmt(avg, isBytes)}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-default-400">Δ</div>
                <div
                  className={
                    "font-medium " + (delta > 0
                      ? "text-warning-700"
                      : delta < 0
                      ? "text-success-700"
                      : "text-default-500")
                  }
                >
                  {delta > 0 ? "+" : ""}{fmt(delta, isBytes)}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function metricGetter(m: ResourceMetric): (s: NormalizedSample) => number {
  switch (m) {
    case "mem": return (s) => s.memBytes;
    case "cpu": return (s) => s.cpuPct;
    case "netIn": return (s) => s.netInBytes;
    case "netOut": return (s) => s.netOutBytes;
    case "blockRead": return (s) => s.blockReadBytes;
  }
}

function fmt(v: number, isBytes: boolean): string {
  if (!Number.isFinite(v)) return "—";
  if (isBytes) return formatBytes(Math.abs(v)) + (v < 0 ? " ↓" : "");
  return `${v.toFixed(2)}%`;
}
