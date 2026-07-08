import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { chartColors } from "../../utils/chartColors";

export interface MiniDonutSlice {
  key: string;
  label: string;
  value: number;
  color?: string;
}

export interface MiniDonutProps {
  slices: MiniDonutSlice[];
  size?: number;
  ariaLabel?: string;
}

const DEFAULT_PALETTE = [
  chartColors.primary,
  chartColors.subtle,
  chartColors.success,
  chartColors.warning,
  chartColors.danger,
];

/** Donut de 2-5 segmentos para desgloses binomiales/pequeños
 *  (ej: devs con-key / sin-key). Sin labels sobre las porciones (van en
 *  el tooltip); el consumidor pone su leyenda al lado si la quiere. */
export function MiniDonut({
  slices, size = 64, ariaLabel,
}: MiniDonutProps) {
  const total = slices.reduce((s, x) => s + Math.max(0, x.value), 0);
  return (
    <div
      style={{ width: size, height: size }}
      role="img"
      aria-label={ariaLabel}
    >
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={slices}
            dataKey="value"
            nameKey="label"
            innerRadius="62%"
            outerRadius="100%"
            paddingAngle={slices.length > 1 ? 2 : 0}
            stroke="none"
            isAnimationActive={false}
          >
            {slices.map((s, i) => (
              <Cell
                key={s.key}
                fill={s.color ?? DEFAULT_PALETTE[i % DEFAULT_PALETTE.length]}
              />
            ))}
          </Pie>
          <Tooltip
            wrapperStyle={{ outline: "none" }}
            contentStyle={{
              backgroundColor: "hsl(var(--heroui-content1))",
              border: "1px solid hsl(var(--heroui-divider))",
              borderRadius: 6,
              fontSize: 12,
            }}
            formatter={(v, name) => {
              const num = typeof v === "number" ? v : Number(v ?? 0);
              const pct = total > 0 ? Math.round((num / total) * 100) : 0;
              return [`${num} (${pct}%)`, String(name ?? "")];
            }}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
