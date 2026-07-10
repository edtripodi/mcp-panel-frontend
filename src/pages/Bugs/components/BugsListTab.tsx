import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { PlanKind } from "../../../api/types";
import { PlansFilters } from "../../Plans/components/PlansFilters";
import { PlansSummaryTable } from "../../Plans/components/PlansSummaryTable";
import { PlansTable } from "../../Plans/components/PlansTable";
import { PlansViewTabs } from "../../Plans/components/PlansViewTabs";
import { usePlansTabCounters } from "../../Plans/hooks/usePlansTabCounters";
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
  /** Atajo del Chip de la columna Pipeline: abre el detalle pre-abierto en
   *  la tab Feature-flow (útil para bugs `complex` que van por el pipeline
   *  y esperan respuesta humana). */
  onOpenBugFlow?: (planId: number) => void;
}

/** Tab "Listado" de /bugs: reutiliza la maquinaria de /plans (filtros,
 *  view tabs activo/finalizado/mis-*, tabla con cursor pagination)
 *  forzando `kind_in=bug` server-side via `kindsOverride`. */
export function BugsListTab({ onSelectBug, onOpenBugFlow }: BugsListTabProps) {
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
    setSp(
      (prev) => filtersToUrl({ ...filtersFromUrl(prev), ...patch }),
      { replace: true },
    );
  }, [setSp]);

  const handleResetFilters = useCallback(() => {
    setSp(filtersToUrl(EMPTY_FILTERS), { replace: true });
  }, [setSp]);

  const { counts: tabCounts } = usePlansTabCounters(
    filters, BUG_ONLY, "bugs",
  );

  return (
    <div className="flex flex-col gap-4 h-full overflow-hidden">
      <div className="flex flex-col gap-4 flex-shrink-0">
        <PlansFilters
          filters={filters}
          onPatch={handlePatchFilters}
          onReset={handleResetFilters}
          showKindFilter={false}
          awaitingConfig={{ kinds: BUG_ONLY, cacheNamespace: "bugs" }}
        />
        <PlansSummaryTable
          filters={filters}
          kinds={BUG_ONLY}
          unitLabel="Bugs"
          cacheNamespace="bugs"
        />
      </div>
      <div className="flex-shrink-0">
        <PlansViewTabs
          value={filters.view}
          onChange={(v) => handlePatchFilters({ view: v })}
          pinnedView={pinnedView}
          onTogglePin={handleTogglePin}
          counts={tabCounts}
        />
      </div>
      <div className="flex-1 min-h-0">
        <PlansTable
          filters={filters}
          kindsOverride={BUG_ONLY}
          onSelectPlan={onSelectBug}
          onOpenFlow={onOpenBugFlow}
          tableId="bugs-table"
          columnDefaultOverrides={{
            created_at: true, closed_at: true, pipeline: true,
          }}
        />
      </div>
    </div>
  );
}
