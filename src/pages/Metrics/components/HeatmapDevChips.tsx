import { Chip } from "@heroui/chip";
import type { ActivityHeatmapDevBreakdown } from "../../../api/types";

export interface HeatmapDevChipsProps {
  devs: ActivityHeatmapDevBreakdown[];
  hovered: ActivityHeatmapDevBreakdown | null;
  onHoverDev: (dev: ActivityHeatmapDevBreakdown | null) => void;
}

/** Strip de chips (uno por dev en `by_dev`). Hover/focus dim-ea las celdas
 *  de la matriz agregada donde ese dev no tuvo actividad — spotlight sin
 *  romper la vista total. */
export function HeatmapDevChips({
  devs, hovered, onHoverDev,
}: HeatmapDevChipsProps) {
  if (devs.length === 0) return null;
  return (
    <div>
      <p className="text-xs font-semibold text-default-500 uppercase mb-2">
        Resaltar por dev (hover)
      </p>
      <div className="flex flex-wrap gap-1.5">
        {devs.map((dev) => {
          const active = hovered?.dev_id === dev.dev_id;
          const label = (dev.name || dev.email) + " · " + dev.total;
          return (
            <span
              key={dev.dev_id}
              tabIndex={0}
              role="button"
              aria-pressed={active}
              aria-label={`Resaltar actividad de ${dev.name || dev.email}`}
              onMouseEnter={() => onHoverDev(dev)}
              onMouseLeave={() => onHoverDev(null)}
              onFocus={() => onHoverDev(dev)}
              onBlur={() => onHoverDev(null)}
              className="cursor-pointer outline-none rounded-full focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Chip
                size="sm"
                variant={active ? "solid" : "flat"}
                color={active ? "primary" : "default"}
              >
                {label}
              </Chip>
            </span>
          );
        })}
      </div>
    </div>
  );
}
