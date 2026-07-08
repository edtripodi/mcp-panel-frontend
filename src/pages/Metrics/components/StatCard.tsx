import { Chip } from "@heroui/chip";
import type { ReactNode } from "react";

export interface StatCardProps {
  label: string;
  value: string | number;
  description?: string;
  /** Si se provee, agrega un chip de color al lado del valor. */
  badge?: {
    text: string;
    color?: "default" | "primary" | "success" | "warning" | "danger";
  };
  /** Mini-visual embebido entre el valor y la descripción (progress bar,
   *  donut, ring, sparkline). Opcional: cards sin chart mantienen la
   *  altura original. */
  chart?: ReactNode;
  /** `compact` reduce padding y tipografía para grillas densas de xl. */
  size?: "default" | "compact";
}

/** Tile de stat para dashboards de Metrics. Layout vertical: label arriba,
 *  valor grande en el medio, chart opcional, descripción chica abajo. */
export function StatCard({
  label, value, description, badge, chart, size = "default",
}: StatCardProps) {
  const isCompact = size === "compact";
  return (
    <div
      className={
        "bg-default-50 rounded-md " +
        (isCompact ? "p-2.5 space-y-0.5" : "p-4 space-y-1")
      }
    >
      <p
        className={
          "uppercase tracking-wide text-default-500 " +
          (isCompact ? "text-[10px]" : "text-xs")
        }
      >
        {label}
      </p>
      <div className="flex items-baseline gap-2">
        <p
          className={
            "font-semibold text-foreground " +
            (isCompact ? "text-xl" : "text-2xl")
          }
        >
          {value}
        </p>
        {badge && (
          <Chip size="sm" variant="flat" color={badge.color ?? "default"}>
            {badge.text}
          </Chip>
        )}
      </div>
      {chart && <div className={isCompact ? "pt-0.5" : "pt-1"}>{chart}</div>}
      {description && (
        <p
          className={
            "text-default-500 " + (isCompact ? "text-[11px]" : "text-xs")
          }
        >
          {description}
        </p>
      )}
    </div>
  );
}
