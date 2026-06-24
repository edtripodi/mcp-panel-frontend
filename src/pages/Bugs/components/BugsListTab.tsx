import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import type { PlanKind } from "../../../api/types";
import { PlansFilters } from "../../Plans/components/PlansFilters";
import { PlansTable } from "../../Plans/components/PlansTable";
import { PlansViewTabs } from "../../Plans/components/PlansViewTabs";
import {
  EMPTY_FILTERS, type PlansFilters as Filters,
} from "../../Plans/types/filters";
import {
  filtersFromUrl, filtersToUrl,
} from "../../Plans/utils/serializeFilters";

const BUG_ONLY: PlanKind[] = ["bug"];

export interface BugsListTabProps {
  onSelectBug: (planId: number) => void;
}

/** Tab "Listado" de /bugs: reutiliza la maquinaria de /plans (filtros,
 *  view tabs activo/finalizado/mis-*, tabla con cursor pagination)
 *  forzando `kind_in=bug` server-side via `kindsOverride`. */
export function BugsListTab({ onSelectBug }: BugsListTabProps) {
  const [sp, setSp] = useSearchParams();
  const filters = useMemo<Filters>(() => filtersFromUrl(sp), [sp]);

  const handlePatchFilters = useCallback((patch: Partial<Filters>) => {
    setSp(filtersToUrl({ ...filtersFromUrl(sp), ...patch }), { replace: true });
  }, [setSp, sp]);

  const handleResetFilters = useCallback(() => {
    setSp(filtersToUrl(EMPTY_FILTERS), { replace: true });
  }, [setSp]);

  return (
    <div className="flex flex-col gap-4 h-full overflow-hidden">
      <div className="flex-shrink-0">
        <PlansFilters
          filters={filters}
          onPatch={handlePatchFilters}
          onReset={handleResetFilters}
          showKindFilter={false}
        />
      </div>
      <div className="flex-shrink-0">
        <PlansViewTabs
          value={filters.view}
          onChange={(v) => handlePatchFilters({ view: v })}
        />
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto">
        <PlansTable
          filters={filters}
          kindsOverride={BUG_ONLY}
          onSelectPlan={onSelectBug}
          tableId="bugs-table"
          columnDefaultOverrides={{ created_at: true, closed_at: true }}
        />
      </div>
    </div>
  );
}
