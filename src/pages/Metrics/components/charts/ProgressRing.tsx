import { chartColors } from "../../../../lib/chartColors";

export interface ProgressRingProps {
  /** 0..1. Se clampa. */
  progress: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  /** Texto adentro del ring (ej: "38%"). Opcional. */
  centerText?: string;
  ariaLabel?: string;
}

/** SVG ring para % completado. Usado por el sprint más próximo a vencer:
 *  `progress = (now - starts_at) / (ends_at - starts_at)`. */
export function ProgressRing({
  progress, size = 44, strokeWidth = 4,
  color = chartColors.primary, centerText, ariaLabel,
}: ProgressRingProps) {
  const clamped = Math.min(1, Math.max(0, progress));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped);
  const center = size / 2;
  return (
    <div
      className="inline-flex items-center justify-center relative"
      style={{ width: size, height: size }}
      role="img"
      aria-label={ariaLabel ?? `${Math.round(clamped * 100)}% completado`}
    >
      <svg width={size} height={size}>
        <circle
          cx={center} cy={center} r={radius}
          fill="none" stroke={chartColors.track} strokeWidth={strokeWidth}
        />
        <circle
          cx={center} cy={center} r={radius}
          fill="none" stroke={color} strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform={`rotate(-90 ${center} ${center})`}
          style={{ transition: "stroke-dashoffset 300ms" }}
        />
      </svg>
      {centerText && (
        <span className="absolute text-[10px] font-semibold text-foreground tabular-nums">
          {centerText}
        </span>
      )}
    </div>
  );
}
