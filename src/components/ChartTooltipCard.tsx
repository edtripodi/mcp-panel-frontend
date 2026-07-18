import { Tooltip } from "@heroui/tooltip";
import type { ReactElement, ReactNode } from "react";

export interface ChartTooltipRow {
  label: string;
  value: string;
  /** Token Tailwind para el swatch (ej. "bg-primary", "bg-success"). */
  color?: string;
  /** Forma del swatch — "square" para barras/bloques, "line" para series de
   *  línea (rectángulo fino). Default `square`. */
  swatchShape?: "square" | "line";
}

export type ChartTooltipVariant = "action" | "kpi" | "dense";

export interface ChartTooltipCardProps {
  /** `action` = solo title (icon-only buttons). `kpi` = title + subtitle + rows
   *  con UN dato (label:"valor"). `dense` = title + subtitle? + rows[] + footer?
   *  (breakdown de charts). Default `dense` por compat. */
  variant?: ChartTooltipVariant;
  title: string;
  subtitle?: string;
  rows?: ChartTooltipRow[];
  /** Footer opcional para hints o contexto. Solo aplica en `dense`. */
  footer?: ReactNode;
}

/** Card estructurada para usar como `content` de un HeroUI `<Tooltip>`. Tres
 *  variantes según densidad (§10 "Tooltip — variantes canónicas" del agent
 *  estructura-ui-ux). El consumidor debe pasar `classNames={CHART_TOOLTIP_CLASSES}`
 *  para el surface claro — el default de Tooltip es dark bg. */
export function ChartTooltipCard({
  variant = "dense",
  title,
  subtitle,
  rows,
  footer,
}: ChartTooltipCardProps) {
  if (variant === "action") {
    return (
      <span className="block max-w-[240px] text-[11px] font-medium text-foreground leading-tight">
        {title}
      </span>
    );
  }

  const showRows = rows && rows.length > 0;
  const showFooter = variant === "dense" && footer;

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
      {showRows && (
        <div className="border-t border-default-200 pt-1 space-y-0.5">
          {rows!.map((r) => (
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
      {showFooter && (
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
    "bg-content2",
    "text-foreground",
    "border border-default-200",
    "shadow-medium",
    "px-2 py-1.5",
    "rounded-md",
  ].join(" "),
};

export interface AppTooltipProps extends ChartTooltipCardProps {
  children: ReactElement;
  /** Override el placement default del Tooltip (top). */
  placement?:
    | "top" | "bottom" | "left" | "right"
    | "top-start" | "top-end"
    | "bottom-start" | "bottom-end"
    | "left-start" | "left-end"
    | "right-start" | "right-end";
  /** `true` deshabilita el tooltip (útil cuando el `title` es opcional). */
  isDisabled?: boolean;
}

/** Wrapper canónico de `<Tooltip>` con las 3 variantes de `<ChartTooltipCard>`.
 *  Aplica los classNames del surface claro + delays canónicos (150/50). Usar
 *  este componente en lugar de armar `<Tooltip content={<ChartTooltipCard .../>}>`
 *  a mano — es la forma corta y garantiza consistencia. */
export function AppTooltip({
  children,
  placement,
  isDisabled,
  variant,
  title,
  subtitle,
  rows,
  footer,
}: AppTooltipProps) {
  return (
    <Tooltip
      classNames={CHART_TOOLTIP_CLASSES}
      delay={150}
      closeDelay={50}
      placement={placement}
      isDisabled={isDisabled}
      content={
        <ChartTooltipCard
          variant={variant}
          title={title}
          subtitle={subtitle}
          rows={rows}
          footer={footer}
        />
      }
    >
      {children}
    </Tooltip>
  );
}
