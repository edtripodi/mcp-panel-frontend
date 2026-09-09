import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { PlanKind, PlanPipelineState } from "../../../api/types";
import {
  ViewModeSwitch, parseViewMode, readStoredViewMode, writeStoredViewMode,
  type ViewMode,
} from "../../../components/ViewModeSwitch";
import { PlansCards } from "../../Plans/components/PlansCards";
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
import { isFrViewParam } from "../utils/frViewParams";

const FEATURE_REQUEST_ONLY: PlanKind[] = ["feature_request"];

/** Sección de pin de vista por defecto (localStorage). Independiente de
 *  /plans y /bugs para que cada sección recuerde su tab pinneada. */
const PIN_SECTION = "feature-requests";

/** Section para persistir el ViewMode (table|cards) en localStorage. */
const VIEW_MODE_SECTION = "feature-requests";

export interface FeatureRequestsListTabProps {
  onSelectPlan: (planId: number) => void;
  onOpenFlow: (planId: number, pipeline: PlanPipelineState) => void;
}

/** Tab "Listado" de `/feature-requests`. Reusa la maquinaria de /plans
 *  (filtros, view tabs, tabla con cursor pagination + ACL) fijando
 *  `kind_in=feature_request` server-side. */
export function FeatureRequestsListTab({
  onSelectPlan, onOpenFlow,
}: FeatureRequestsListTabProps) {
  const [sp, setSp] = useSearchParams();
  const filters = useMemo<Filters>(() => filtersFromUrl(sp), [sp]);
  const viewMode = useMemo(() => parseViewMode(sp.get("ui")), [sp]);

  const handleSetViewMode = useCallback((next: ViewMode) => {
    writeStoredViewMode(VIEW_MODE_SECTION, next);
    setSp((prev) => {
      const params = new URLSearchParams(prev);
      if (next === "table") params.delete("ui");
      else params.set("ui", next);
      return params;
    }, { replace: true });
  }, [setSp]);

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
      setSp((prev) => {
        const next = filtersToUrl({ ...filtersFromUrl(prev), view: pinned });
        return preserveViewParams(prev, next);
      }, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Seed inicial del ViewMode desde localStorage: mismo patrón que pinnedView.
  useEffect(() => {
    if (sp.has("ui")) return;
    const stored = readStoredViewMode(VIEW_MODE_SECTION);
    if (stored && stored !== "table") {
      const params = new URLSearchParams(sp);
      params.set("ui", stored);
      setSp(params, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePatchFilters = useCallback((patch: Partial<Filters>) => {
    setSp((prev) => {
      const next = filtersToUrl({ ...filtersFromUrl(prev), ...patch });
      return preserveViewParams(prev, next);
    }, { replace: true });
  }, [setSp]);

  const handleResetFilters = useCallback(() => {
    setSp(
      (prev) => preserveViewParams(prev, filtersToUrl(EMPTY_FILTERS)),
      { replace: true },
    );
  }, [setSp]);

  const { counts: tabCounts } = usePlansTabCounters(
    filters, FEATURE_REQUEST_ONLY, "feature_requests",
  );

  return (
    <div className="flex flex-col gap-4 h-full overflow-hidden">
      <div className="flex-shrink-0">
        <PlansSummaryTable
          filters={filters}
          kinds={FEATURE_REQUEST_ONLY}
          unitLabel="FR"
          cacheNamespace="feature_requests"
          rightSlot={
            <PlansFilters
              filters={filters}
              onPatch={handlePatchFilters}
              onReset={handleResetFilters}
              showKindFilter={false}
              kindsOverride={FEATURE_REQUEST_ONLY}
              awaitingConfig={{
                kinds: FEATURE_REQUEST_ONLY,
                cacheNamespace: "feature_requests",
              }}
              compact
            />
          }
        />
      </div>
      <div className="flex-shrink-0 flex items-center justify-between gap-3 flex-wrap">
        <PlansViewTabs
          value={filters.view}
          onChange={(v) => handlePatchFilters({ view: v })}
          pinnedView={pinnedView}
          onTogglePin={handleTogglePin}
          counts={tabCounts}
        />
        <ViewModeSwitch value={viewMode} onChange={handleSetViewMode} />
      </div>
      <div className="flex-1 min-h-0">
        {viewMode === "table" ? (
          <PlansTable
            filters={filters}
            kindsOverride={FEATURE_REQUEST_ONLY}
            onSelectPlan={onSelectPlan}
            onOpenFlow={onOpenFlow}
            tableId="feature-requests-table"
            columnDefaultOverrides={{ created_at: true, pipeline: true }}
          />
        ) : (
          <PlansCards
            filters={filters}
            kindsOverride={FEATURE_REQUEST_ONLY}
            onSelectPlan={onSelectPlan}
            onOpenFlow={onOpenFlow}
          />
        )}
      </div>
    </div>
  );
}

/** `filtersToUrl` construye un `URLSearchParams` desde cero, así que sin este
 *  merge cualquier patch de la barra se lleva puesta la tab activa (y con ella
 *  te saca de la página que estabas mirando). Antes de que la página tuviera
 *  tabs esto sólo perdía el view mode y pasaba desapercibido. */
function preserveViewParams(
  prev: URLSearchParams, next: URLSearchParams,
): URLSearchParams {
  for (const [key, value] of prev.entries()) {
    if (isFrViewParam(key)) next.set(key, value);
  }
  return next;
}
