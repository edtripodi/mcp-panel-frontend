import {
  Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";
import type { LlmUsageGlobal } from "../../../../api/types";
import { formatUsd } from "../../../../lib/formatDuration";
import { chartColors, spendPctColor } from "../../../../lib/chartColors";

type LlmUsageRow = LlmUsageGlobal["by_dev"][number];

export interface LlmSpendBarChartProps {
  rows: LlmUsageRow[];
  /** Top N devs a mostrar (sorted desc por spend). Default 10 — encaja
   *  en la vista compacta xl sin scroll. Pasar `Infinity` para todos. */
  topN?: number;
}

interface ChartRow {
  key: string;
  devLabel: string;
  spend: number;
  cap: number | null;
  pct: number | null;
  hasKey: boolean;
}

const ROW_HEIGHT = 20;
const MIN_HEIGHT = 160;

/** Bar chart horizontal ordenado por spend desc. Cada barra: spend con
 *  color por `spend_pct` (verde/amarillo/rojo). Cuando el dev tiene
 *  `max_budget`, se dibuja una ReferenceLine vertical en ese valor para
 *  que se vea "cuánto le queda de cap". */
export function LlmSpendBarChart({ rows, topN = 10 }: LlmSpendBarChartProps) {
  const sorted = [...rows]
    .filter(Boolean)
    .sort((a, b) => (b?.spend ?? 0) - (a?.spend ?? 0));
  const capped = Number.isFinite(topN) ? sorted.slice(0, topN) : sorted;
  const truncated = sorted.length - capped.length;

  const data: ChartRow[] = capped.map((r) => ({
    key: String(r.dev_id),
    devLabel: r.name || r.email,
    spend: r.spend ?? 0,
    cap: r.max_budget ?? null,
    pct: r.spend_pct ?? null,
    hasKey: r.has_key,
  }));

  if (data.length === 0) {
    return (
      <p className="text-default-500 text-sm">
        No hay devs con virtual-key configurada todavía.
      </p>
    );
  }

  const maxCap = data.reduce(
    (m, r) => (r.cap != null && r.cap > m ? r.cap : m),
    0,
  );
  const maxSpend = data.reduce((m, r) => (r.spend > m ? r.spend : m), 0);
  const domainMax = Math.max(maxCap, maxSpend) || 1;

  const height = Math.max(MIN_HEIGHT, data.length * ROW_HEIGHT + 32);

  return (
    <div className="space-y-1">
      <div style={{ width: "100%", height }}>
        <ResponsiveContainer>
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 4, right: 32, bottom: 4, left: 4 }}
        >
          <XAxis
            type="number"
            domain={[0, domainMax]}
            tickFormatter={(v: number) => formatUsd(v)}
            stroke={chartColors.muted}
            tick={{ fontSize: 10 }}
          />
          <YAxis
            type="category"
            dataKey="devLabel"
            width={120}
            stroke={chartColors.muted}
            tick={{ fontSize: 10 }}
          />
          <Tooltip
            cursor={{ fill: chartColors.track, opacity: 0.4 }}
            wrapperStyle={{ outline: "none" }}
            contentStyle={{
              backgroundColor: "hsl(var(--heroui-content1))",
              border: "1px solid hsl(var(--heroui-divider))",
              borderRadius: 6,
              fontSize: 12,
            }}
            labelStyle={{ color: "hsl(var(--heroui-foreground))" }}
            content={({ active, payload }) => {
              if (!active || !payload || payload.length === 0) return null;
              const p = payload[0].payload as ChartRow;
              return (
                <div className="text-xs space-y-0.5">
                  <div className="font-semibold text-foreground">
                    {p.devLabel}
                  </div>
                  <div>Spend: <span className="tabular-nums">{formatUsd(p.spend)}</span></div>
                  <div>
                    Cap: <span className="tabular-nums">
                      {p.cap != null ? formatUsd(p.cap) : "sin cap"}
                    </span>
                  </div>
                  {p.pct != null && (
                    <div>
                      % usado: <span className="tabular-nums">
                        {p.pct.toFixed(0)}%
                      </span>
                    </div>
                  )}
                  {!p.hasKey && (
                    <div className="text-default-500 italic">
                      sin key activa
                    </div>
                  )}
                </div>
              );
            }}
          />
          <Bar
            dataKey="spend"
            barSize={12}
            radius={[0, 3, 3, 0]}
            isAnimationActive={false}
          >
            {data.map((r) => (
              <Cell key={r.key} fill={spendPctColor(r.pct)} />
            ))}
          </Bar>
          {maxCap > 0 && (
            <ReferenceLine
              x={maxCap}
              stroke={chartColors.muted}
              strokeDasharray="3 3"
              label={{
                value: `cap máx ${formatUsd(maxCap)}`,
                position: "insideTopRight",
                fill: chartColors.muted,
                fontSize: 9,
              }}
            />
          )}
        </BarChart>
      </ResponsiveContainer>
      </div>
      {truncated > 0 && (
        <p className="text-[10px] text-default-400 italic">
          Mostrando top {data.length} de {sorted.length}. Ver "Tabla completa"
          para el resto ({truncated} dev{truncated === 1 ? "" : "s"} más).
        </p>
      )}
    </div>
  );
}
