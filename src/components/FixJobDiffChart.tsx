import { Tooltip } from "@heroui/tooltip";
import type { FixJobDiffStat } from "../api/types";
import { CHART_TOOLTIP_CLASSES, ChartTooltipCard } from "./ChartTooltipCard";

const NUM_FMT = new Intl.NumberFormat("es-AR");

export interface FixJobDiffChartProps {
  diffStat: FixJobDiffStat;
  /** Tope opcional de archivos a renderizar en la lista. Si la cantidad real
   *  excede el tope, mostramos los primeros `maxFiles` (ordenados por cambio
   *  descendente) y un texto "+N más" al final. Útil cuando el componente
   *  vive en una columna con altura fija. Default: sin tope. */
  maxFiles?: number;
}

/** Gráfico del diff del fix: total additions vs removals como barra horizontal,
 *  y mini-bars por archivo. Cada mini-bar es Tooltip-hover con detalle por
 *  archivo. Útil para captar de un vistazo qué tan invasivo fue el fix. */
export function FixJobDiffChart({
  diffStat, maxFiles,
}: FixJobDiffChartProps) {
  const totalAdded = diffStat.total_added ?? 0;
  const totalRemoved = diffStat.total_removed ?? 0;
  const totalChange = totalAdded + totalRemoved;
  const addPct = totalChange > 0 ? (totalAdded / totalChange) * 100 : 0;
  const removePct = totalChange > 0 ? (totalRemoved / totalChange) * 100 : 0;

  const allFiles = (diffStat.files ?? [])
    .filter(Boolean)
    .slice()
    .sort((a, b) => {
      const aChange = (a.added ?? 0) + (a.removed ?? 0);
      const bChange = (b.added ?? 0) + (b.removed ?? 0);
      return bChange - aChange;
    });
  const visibleFiles = maxFiles != null && allFiles.length > maxFiles
    ? allFiles.slice(0, maxFiles)
    : allFiles;
  const hiddenCount = allFiles.length - visibleFiles.length;
  const maxFileChange = visibleFiles.reduce(
    (acc, f) => Math.max(acc, (f.added ?? 0) + (f.removed ?? 0)),
    0,
  );

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-xs font-semibold text-default-500 uppercase">
            Impacto del fix
          </p>
          <p className="text-xs text-default-500 tabular-nums">
            {NUM_FMT.format(diffStat.files_changed ?? allFiles.length)} archivo
            {(diffStat.files_changed ?? allFiles.length) === 1 ? "" : "s"}
          </p>
        </div>
        <div
          className="h-4 w-full bg-default-100 rounded-md overflow-hidden flex"
          role="img"
          aria-label={`Total: ${NUM_FMT.format(totalAdded)} agregadas, ${NUM_FMT.format(totalRemoved)} removidas`}
        >
          <Tooltip
            content={
              <ChartTooltipCard
                title="Líneas agregadas"
                rows={[
                  {
                    label: "Total",
                    value: NUM_FMT.format(totalAdded),
                    color: "bg-success",
                  },
                  { label: "Participación", value: `${addPct.toFixed(1)}%` },
                ]}
              />
            }
            classNames={CHART_TOOLTIP_CLASSES}
            placement="top"
            delay={150}
          >
            <div
              className="bg-success h-full"
              style={{ width: `${addPct}%` }}
            />
          </Tooltip>
          <Tooltip
            content={
              <ChartTooltipCard
                title="Líneas removidas"
                rows={[
                  {
                    label: "Total",
                    value: NUM_FMT.format(totalRemoved),
                    color: "bg-danger",
                  },
                  { label: "Participación", value: `${removePct.toFixed(1)}%` },
                ]}
              />
            }
            classNames={CHART_TOOLTIP_CLASSES}
            placement="top"
            delay={150}
          >
            <div
              className="bg-danger h-full"
              style={{ width: `${removePct}%` }}
            />
          </Tooltip>
        </div>
        <div className="flex justify-between text-xs tabular-nums">
          <span className="text-success-700">
            +{NUM_FMT.format(totalAdded)}
          </span>
          <span className="text-danger">
            −{NUM_FMT.format(totalRemoved)}
          </span>
        </div>
      </div>

      {visibleFiles.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-default-500 uppercase">
            Por archivo
          </p>
          <ul className="space-y-1.5">
            {visibleFiles.map((f) => {
              const added = f.added ?? 0;
              const removed = f.removed ?? 0;
              const change = added + removed;
              const widthPct = maxFileChange > 0
                ? (change / maxFileChange) * 100
                : 0;
              const addInner = change > 0 ? (added / change) * widthPct : 0;
              const removeInner = change > 0 ? (removed / change) * widthPct : 0;
              const tooltipContent = (
                <ChartTooltipCard
                  title={f.path}
                  subtitle={`status: ${f.status}`}
                  rows={f.binary
                    ? [{ label: "Tipo", value: "archivo binario" }]
                    : [
                      {
                        label: "Agregadas",
                        value: `+${NUM_FMT.format(added)}`,
                        color: "bg-success",
                      },
                      {
                        label: "Removidas",
                        value: `−${NUM_FMT.format(removed)}`,
                        color: "bg-danger",
                      },
                    ]}
                />
              );
              return (
                <Tooltip
                  key={f.path}
                  content={tooltipContent}
                  classNames={CHART_TOOLTIP_CLASSES}
                  placement="top"
                  delay={150}
                >
                  <li className="space-y-0.5 cursor-default">
                    <div className="flex items-baseline gap-2">
                      <code className="text-[11px] text-default-700 truncate flex-1 min-w-0">
                        {f.path}
                      </code>
                      {f.binary ? (
                        <span className="text-[10px] text-default-400 flex-shrink-0">
                          binario
                        </span>
                      ) : (
                        <span className="text-[10px] tabular-nums flex-shrink-0">
                          <span className="text-success-700">+{added}</span>
                          {" "}
                          <span className="text-danger">−{removed}</span>
                        </span>
                      )}
                    </div>
                    {!f.binary && (
                      <div className="h-1.5 w-full bg-default-100 rounded-sm overflow-hidden flex">
                        <div
                          className="bg-success h-full"
                          style={{ width: `${addInner}%` }}
                        />
                        <div
                          className="bg-danger h-full"
                          style={{ width: `${removeInner}%` }}
                        />
                      </div>
                    )}
                  </li>
                </Tooltip>
              );
            })}
          </ul>
          {hiddenCount > 0 && (
            <p className="text-[11px] text-default-500 text-center">
              + {NUM_FMT.format(hiddenCount)} archivo
              {hiddenCount === 1 ? "" : "s"} más
            </p>
          )}
        </div>
      )}
    </div>
  );
}
