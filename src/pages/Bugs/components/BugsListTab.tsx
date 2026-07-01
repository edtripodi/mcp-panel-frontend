import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { PlanKind } from "../../../api/types";
import { PlansFilters } from "../../Plans/components/PlansFilters";
import { PlansSummaryTable } from "../../Plans/components/PlansSummaryTable";
import { PlansTable } from "../../Plans/components/PlansTable";
import { PlansViewTabs } from "../../Plans/components/PlansViewTabs";
import {
  EMPTY_FILTERS, type PlansFilters as Filters, type PlansView,
} from "../../Plans/types/filters";
import { readPinnedView, writePinnedView } from "../../Plans/utils/pinnedView";
import {
  filtersFromUrl, filtersToUrl,
} from "../../Plans/utils/serializeFilters";

const BUG_ONLY: PlanKind[] = ["bug"];

/** Sección para namespacing del pin de vista por defecto en localStorage.
 *  Independiente del de /plans. */
const PIN_SECTION = "bugs";

export interface BugsListTabProps {
  onSelectBug: (planId: number) => void;
}

/** Tab "Listado" de /bugs: reutiliza la maquinaria de /plans (filtros,
 *  view tabs activo/finalizado/mis-*, tabla con cursor pagination)
 *  forzando `kind_in=bug` server-side via `kindsOverride`. */
export function BugsListTab({ onSelectBug }: BugsListTabProps) {
  const [sp, setSp] = useSearchParams();
  const filters = useMemo<Filters>(() => filtersFromUrl(sp), [sp]);

  const [pinnedView, setPinnedView] = useState<PlansView | null>(
    () => readPinnedView(PIN_SECTION),
  );
  const handleTogglePin = (view: PlansView) => {
    const next = pinnedView === view ? null : view;
    writePinnedView(PIN_SECTION, next);
    setPinnedView(next);
  };

  // Seed inicial desde el pin si la URL no trae `view`. Solo en mount.
  useEffect(() => {
    if (sp.has("view")) return;
    const pinned = readPinnedView(PIN_SECTION);
    if (pinned && pinned !== "all") {
      setSp(filtersToUrl({ ...filtersFromUrl(sp), view: pinned }), {
        replace: true,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePatchFilters = useCallback((patch: Partial<Filters>) => {
    setSp(filtersToUrl({ ...filtersFromUrl(sp), ...patch }), { replace: true });
  }, [setSp, sp]);

  const handleResetFilters = useCallback(() => {
    setSp(filtersToUrl(EMPTY_FILTERS), { replace: true });
  }, [setSp]);

  return (
    <div className="flex flex-col gap-4 h-full overflow-hidden">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 flex-shrink-0 items-start">
        <div className="xl:col-span-2">
          <PlansFilters
            filters={filters}
            onPatch={handlePatchFilters}
            onReset={handleResetFilters}
            showKindFilter={false}
          />
        </div>
        <div className="xl:col-span-1">
          <PlansSummaryTable
            filters={filters}
            kinds={BUG_ONLY}
            unitLabel="Bugs"
            cacheNamespace="bugs"
          />
        </div>
      </div>
      <div className="flex-shrink-0">
        <PlansViewTabs
          value={filters.view}
          onChange={(v) => handlePatchFilters({ view: v })}
          pinnedView={pinnedView}
          onTogglePin={handleTogglePin}
        />
      </div>
      <div className="flex-1 min-h-0">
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
