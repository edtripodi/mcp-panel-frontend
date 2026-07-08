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
}

/** Tile de stat para dashboards de Metrics. Layout vertical: label arriba,
 *  valor grande en el medio, chart opcional, descripción chica abajo. */
export function StatCard({
  label, value, description, badge, chart,
}: StatCardProps) {
  return (
    <div className="bg-default-50 rounded-md p-4 space-y-1">
      <p className="text-xs text-default-500 uppercase tracking-wide">
        {label}
      </p>
      <div className="flex items-baseline gap-2">
        <p className="text-2xl font-semibold text-foreground">{value}</p>
        {badge && (
          <Chip size="sm" variant="flat" color={badge.color ?? "default"}>
            {badge.text}
          </Chip>
        )}
      </div>
      {chart && <div className="pt-1">{chart}</div>}
      {description && (
        <p className="text-xs text-default-500">{description}</p>
      )}
    </div>
  );
}
