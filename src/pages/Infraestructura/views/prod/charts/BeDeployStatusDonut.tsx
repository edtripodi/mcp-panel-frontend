import { useMemo } from "react";
import type { BeDeployRequest, BeDeployStatus } from "../../../../../api/types";

interface Props {
  deploys: BeDeployRequest[];
}

/** Color por status alineado con los tokens de HeroUI. Se usa CSS var directo
 *  porque estamos en SVG (Tailwind no aplica a `stroke`). */
const STATUS_COLORS: Record<BeDeployStatus, string> = {
  success: "hsl(var(--heroui-success-500))",
  failed: "hsl(var(--heroui-danger-500))",
  request_failed: "hsl(var(--heroui-danger-400))",
  cancelled: "hsl(var(--heroui-default-400))",
  running: "hsl(var(--heroui-primary-500))",
  requested: "hsl(var(--heroui-primary-400))",
};

/** Donut hand-rolled con distribución de status del historial de deploys
 *  BE (peculiaridad #7 — sin librería de charts). SVG puro, arcos por
 *  `stroke-dasharray`. Legend a la derecha con conteos. Se oculta cuando
 *  no hay deploys. */
export function BeDeployStatusDonut({ deploys }: Props) {
  const counts = useMemo(() => {
    const map = new Map<BeDeployStatus, number>();
    for (const d of deploys) {
      map.set(d.status, (map.get(d.status) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [deploys]);
  const total = deploys.length;
  if (total === 0) return null;

  const size = 90;
  const radius = 34;
  const strokeWidth = 12;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;

  return (
    <div className="flex items-center gap-4">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={`Distribución de status: ${total} deploys en total`}
      >
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="hsl(var(--heroui-default-100))"
          strokeWidth={strokeWidth}
        />
        {counts.map(([status, count]) => {
          const fraction = count / total;
          const dashLength = fraction * circumference;
          const dashOffset = -cumulative * circumference;
          cumulative += fraction;
          return (
            <circle
              key={status}
              cx={cx}
              cy={cy}
              r={radius}
              fill="none"
              stroke={STATUS_COLORS[status]}
              strokeWidth={strokeWidth}
              strokeDasharray={`${dashLength} ${circumference}`}
              strokeDashoffset={dashOffset}
              transform={`rotate(-90 ${cx} ${cy})`}
            />
          );
        })}
        <text
          x={cx}
          y={cy}
          textAnchor="middle"
          dominantBaseline="middle"
          className="fill-foreground text-xs font-semibold"
        >
          {total}
        </text>
      </svg>
      <div className="flex flex-col gap-1 text-xs">
        {counts.map(([status, count]) => (
          <div key={status} className="flex items-center gap-1.5">
            <span
              className="w-2 h-2 rounded-sm"
              style={{ backgroundColor: STATUS_COLORS[status] }}
              aria-hidden
            />
            <span className="text-default-700 capitalize">{status}</span>
            <span className="text-default-500">({count})</span>
          </div>
        ))}
      </div>
    </div>
  );
}
