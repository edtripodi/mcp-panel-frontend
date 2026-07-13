import { Tooltip } from "@heroui/tooltip";
import { useMemo } from "react";
import {
  featureVerdictColor, featureVerdictKeyLabel, featureVerdictLabel,
} from "../../../../../api/labels";
import type { FeatureVerdictEntry } from "../../../../../api/types";
import { CHART_TOOLTIP_CLASSES } from "../../../../../components/ChartTooltipCard";
import {
  distinctRounds, distinctValidators, findVerdict, verdictCounts,
} from "../../../utils/verdictCounts";

export interface VerdictHistoryHeatmapProps {
  verdicts: FeatureVerdictEntry[];
  /** Click en una celda pivotea a Verificación con round+validator activo. */
  onOpenVerdict: (round: number, validatorKey: string) => void;
}

// Tokens semánticos → clases estáticas para que Tailwind purge las vea. Un
// solo tono por state — el heatmap prioriza legibilidad, no gradientes.
const FILL_CLASS: Record<string, string> = {
  success: "fill-success/70 hover:fill-success",
  warning: "fill-warning/70 hover:fill-warning",
  danger: "fill-danger/70 hover:fill-danger",
  default: "fill-default-300 hover:fill-default-400",
};

const CELL = 40;
const GAP = 4;
const HEADER_H = 24;
const LABEL_W = 120;

/** Heatmap N rondas × M validators. Cada celda es un `rect` SVG coloreado
 *  por state del veredicto correspondiente. Hover → `Tooltip` con detail +
 *  counts. Click → pivotea a Verificación. Ausencia de veredicto para un
 *  par (round, validator) se dibuja como celda vacía (default-100). */
export function VerdictHistoryHeatmap({
  verdicts, onOpenVerdict,
}: VerdictHistoryHeatmapProps) {
  const rounds = useMemo(() => distinctRounds(verdicts), [verdicts]);
  const validators = useMemo(() => distinctValidators(verdicts), [verdicts]);

  const width = LABEL_W + rounds.length * (CELL + GAP);
  const height = HEADER_H + validators.length * (CELL + GAP);

  if (rounds.length === 0 || validators.length === 0) {
    return (
      <p className="p-3 text-sm text-default-500 italic">
        Sin data suficiente para armar el heatmap.
      </p>
    );
  }

  return (
    <div className="overflow-auto">
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Evolución del ping-pong entre executor y validators por ronda"
      >
        {/* Header: labels de rondas */}
        {rounds.map((r, i) => (
          <text
            key={`h-${r}`}
            x={LABEL_W + i * (CELL + GAP) + CELL / 2}
            y={HEADER_H - 8}
            textAnchor="middle"
            className="fill-default-500 text-[10px] font-mono"
          >
            r{r}
          </text>
        ))}

        {/* Filas por validator */}
        {validators.map((key, row) => {
          const yRow = HEADER_H + row * (CELL + GAP);
          return (
            <g key={`row-${key}`}>
              <text
                x={LABEL_W - 8}
                y={yRow + CELL / 2}
                textAnchor="end"
                dominantBaseline="middle"
                className="fill-default-700 text-[11px]"
              >
                {featureVerdictKeyLabel(key)}
              </text>
              {rounds.map((r, col) => {
                const v = findVerdict(verdicts, r, key);
                const color = v ? featureVerdictColor(v.state) : "default";
                const fill = FILL_CLASS[color] ?? FILL_CLASS.default;
                const x = LABEL_W + col * (CELL + GAP);
                const counts = v ? verdictCounts(v) : null;
                const tooltip = v ? (
                  <div className="space-y-1 text-xs">
                    <div className="font-semibold">
                      {featureVerdictKeyLabel(v.validator_key)} · round {v.round}
                    </div>
                    <div>{featureVerdictLabel(v.state)}</div>
                    {v.detail && (
                      <div className="text-default-500 max-w-xs whitespace-pre-wrap">
                        {v.detail}
                      </div>
                    )}
                    {counts && counts.calls > 0 && (
                      <div className="font-mono text-default-500">
                        {counts.callsFailed}/{counts.calls} calls fail
                      </div>
                    )}
                    <div className="text-primary text-[10px]">
                      click: abrir en Verificación
                    </div>
                  </div>
                ) : (
                  <span className="text-xs text-default-500">
                    Sin veredicto para round {r} / {featureVerdictKeyLabel(key)}
                  </span>
                );
                return (
                  <Tooltip
                    key={`c-${r}-${key}`}
                    classNames={CHART_TOOLTIP_CLASSES}
                    content={tooltip}
                  >
                    <rect
                      x={x}
                      y={yRow}
                      width={CELL}
                      height={CELL}
                      rx={4}
                      className={`${fill} cursor-pointer transition`}
                      onClick={() => v && onOpenVerdict(r, key)}
                    />
                  </Tooltip>
                );
              })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
