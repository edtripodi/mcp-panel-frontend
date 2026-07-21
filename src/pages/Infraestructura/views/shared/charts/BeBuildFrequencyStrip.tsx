import { useMemo } from "react";
import type { BuildRequest } from "../../../../../api/types";

interface Props {
  builds: BuildRequest[];
  /** Ancho total en px del strip. Default 160. */
  width?: number;
}

/** Strip horizontal hand-rolled (peculiaridad #7) con dots proporcionales
 *  al tiempo entre builds, coloreados por status. Máximo 20 builds — más
 *  antiguos se descartan. Sin librerías. `<title>` SVG-native para tooltip
 *  al hover (evita el pattern HeroUI Tooltip que requiere ref forwarding
 *  a `<circle>`). */
export function BeBuildFrequencyStrip({ builds, width = 160 }: Props) {
  const sorted = useMemo(() => {
    return [...builds]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .slice(-20);
  }, [builds]);

  if (sorted.length === 0) return null;

  const height = 22;
  const r = 4;
  const first = new Date(sorted[0].created_at).getTime();
  const last = new Date(sorted[sorted.length - 1].created_at).getTime();
  const range = Math.max(last - first, 1);

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="flex-shrink-0"
      role="img"
      aria-label={`Frecuencia de builds: ${sorted.length} en el rango`}
    >
      <line
        x1={r}
        y1={height / 2}
        x2={width - r}
        y2={height / 2}
        stroke="hsl(var(--heroui-default-200))"
        strokeWidth={1}
      />
      {sorted.map((b) => {
        const t = new Date(b.created_at).getTime();
        const x =
          sorted.length === 1
            ? width / 2
            : ((t - first) / range) * (width - 2 * r) + r;
        const color = colorForStatus(b.status);
        return (
          <circle
            key={b.id}
            cx={x}
            cy={height / 2}
            r={r}
            fill={color}
            stroke="hsl(var(--heroui-content1))"
            strokeWidth={1}
          >
            <title>
              {(b.result?.version ?? b.git_ref) + " · " + b.status + " · " + b.created_at}
            </title>
          </circle>
        );
      })}
    </svg>
  );
}

function colorForStatus(status: string): string {
  switch (status) {
    case "success":
      return "hsl(var(--heroui-success-500))";
    case "failed":
      return "hsl(var(--heroui-danger-500))";
    case "pending":
      return "hsl(var(--heroui-warning-500))";
    case "running":
      return "hsl(var(--heroui-primary-500))";
    default:
      return "hsl(var(--heroui-default-400))";
  }
}
