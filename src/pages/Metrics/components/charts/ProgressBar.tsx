import { chartColors } from "../../../../lib/chartColors";

export interface ProgressBarProps {
  value: number;
  max: number;
  /** Color de la barra rellena. Default = primary. Pasar un token de
   *  `chartColors` (`chartColors.success`, etc.) o hex. */
  color?: string;
  /** Muestra `{value}/{max}` al final. Default true. */
  showRatio?: boolean;
  /** Texto contextual a la derecha en vez de ratio (ej: "68%"). */
  hint?: string;
  ariaLabel?: string;
}

/** Barra horizontal simple (div + width%). Track dim, fill coloreado.
 *  Recharts es overkill para 1 barra. Respeta tokens HeroUI. */
export function ProgressBar({
  value, max, color = chartColors.primary,
  showRatio = true, hint, ariaLabel,
}: ProgressBarProps) {
  const clamped = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className="flex items-center gap-2">
      <div
        className="flex-1 h-2 bg-default-100 rounded-full overflow-hidden"
        role="progressbar"
        aria-label={ariaLabel}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
      >
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${clamped}%`, backgroundColor: color }}
        />
      </div>
      {hint != null ? (
        <span className="text-xs text-default-500 tabular-nums">{hint}</span>
      ) : showRatio ? (
        <span className="text-xs text-default-500 tabular-nums">
          {`${value} / ${max}`}
        </span>
      ) : null}
    </div>
  );
}
