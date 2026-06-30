import type { ReactNode } from "react";

export interface ChartTooltipRow {
  label: string;
  value: string;
  /** Token Tailwind para el swatch (ej. "bg-primary", "bg-success"). */
  color?: string;
  /** Forma del swatch — "square" para barras/bloques, "line" para series de
   *  línea (rectángulo fino). Default `square`. */
  swatchShape?: "square" | "line";
}

export interface ChartTooltipCardProps {
  title: string;
  subtitle?: string;
  rows: ChartTooltipRow[];
  /** Footer opcional para hints o contexto. */
  footer?: ReactNode;
}

/** Card estructurada para usar como `content` de un HeroUI `<Tooltip>`. Pensado
 *  para mostrar el desglose de métricas de una fase/categoría de un chart. El
 *  consumidor debe pasar `classNames.content` con un surface claro (light card)
 *  porque el default de Tooltip es dark bg. */
export function ChartTooltipCard({
  title, subtitle, rows, footer,
}: ChartTooltipCardProps) {
  return (
    <div className="min-w-[180px] max-w-[260px] text-xs space-y-1 py-0.5">
      <div className="flex flex-col leading-tight">
        <span className="text-[11px] font-semibold text-foreground">
          {title}
        </span>
        {subtitle && (
          <span className="text-[10px] text-default-500">{subtitle}</span>
        )}
      </div>
      {rows.length > 0 && (
        <div className="border-t border-default-200 pt-1 space-y-0.5">
          {rows.map((r) => (
            <div
              key={r.label}
              className="flex items-center justify-between gap-3"
            >
              <span className="flex items-center gap-1.5 text-default-600">
                {r.color && (
                  <span
                    className={`inline-block ${
                      r.swatchShape === "line"
                        ? "w-3 h-[2px]"
                        : "w-2.5 h-2.5 rounded-sm"
                    } ${r.color}`}
                    aria-hidden
                  />
                )}
                {r.label}
              </span>
              <span className="text-foreground tabular-nums font-medium">
                {r.value}
              </span>
            </div>
          ))}
        </div>
      )}
      {footer && (
        <div className="border-t border-default-200 pt-1 text-[10px] text-default-500">
          {footer}
        </div>
      )}
    </div>
  );
}

/** ClassNames recomendados para `<Tooltip classNames={CHART_TOOLTIP_CLASSES}>`
 *  cuando se usa con `<ChartTooltipCard>` adentro. Surface claro para que el
 *  card se lea (default del Tooltip es bg dark con texto light). */
export const CHART_TOOLTIP_CLASSES = {
  content: [
    "bg-content1",
    "text-foreground",
    "border border-default-200",
    "shadow-medium",
    "px-2 py-1.5",
    "rounded-md",
  ].join(" "),
};
