import { DatePicker } from "@heroui/date-picker";
import type { DateValue } from "@internationalized/date";
import type { ScopeType } from "../../../api/types";
import { SelectScope } from "../../../components/SelectScope";
import { SelectDevOrTeam } from "./SelectDevOrTeam";

/** Estado de los filtros del Activity Heatmap.
 *
 *  `devOrTeam` es discriminated union: el FE garantiza que solo uno de
 *  `dev_email` / `team_role_slug` se manda al backend (regla 6 + decisión
 *  congelada #4 del plan #1414). */
export type ActivityHeatmapDevOrTeam =
  | { mode: "dev"; devEmail: string }
  | { mode: "team"; teamSlug: string };

export interface ActivityHeatmapFiltersState {
  since: DateValue | null;
  until: DateValue | null;
  scopeType: ScopeType | "";
  scopeId: string;
  devOrTeam: ActivityHeatmapDevOrTeam;
}

export interface ActivityHeatmapFiltersProps {
  filters: ActivityHeatmapFiltersState;
  onPatch: (patch: Partial<ActivityHeatmapFiltersState>) => void;
}

export function ActivityHeatmapFilters({
  filters, onPatch,
}: ActivityHeatmapFiltersProps) {
  return (
    <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6 items-start">
      <div className="col-span-4 md:col-span-4 xl:col-span-3">
        <DatePicker
          size="sm"
          variant="bordered"
          label="Desde"
          value={filters.since}
          onChange={(v) => onPatch({ since: v })}
        />
      </div>

      <div className="col-span-4 md:col-span-4 xl:col-span-3">
        <DatePicker
          size="sm"
          variant="bordered"
          label="Hasta"
          value={filters.until}
          onChange={(v) => onPatch({ until: v })}
        />
      </div>

      <div className="col-span-4 md:col-span-4 xl:col-span-3">
        <SelectScope
          scopeType={filters.scopeType}
          scopeId={filters.scopeId}
          onChange={(next) =>
            onPatch({ scopeType: next.scope_type, scopeId: next.scope_id })
          }
          label="Scope"
        />
      </div>

      <div className="col-span-4 md:col-span-4 xl:col-span-3">
        <SelectDevOrTeam
          devOrTeam={filters.devOrTeam}
          onChange={(next) => onPatch({ devOrTeam: next })}
        />
      </div>
    </div>
  );
}
