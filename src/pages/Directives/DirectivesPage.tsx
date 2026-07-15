import { Card, CardBody } from "@heroui/card";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { PlanKind } from "../../api/types";
import {
  ViewModeSwitch, parseViewMode, readStoredViewMode, writeStoredViewMode,
  type ViewMode,
} from "../../components/ViewModeSwitch";
import { PlansCards } from "../Plans/components/PlansCards";
import { PlansFilters } from "../Plans/components/PlansFilters";
import { PlansModal } from "../Plans/components/PlansModal";
import { PlansSummaryTable } from "../Plans/components/PlansSummaryTable";
import { PlansTable } from "../Plans/components/PlansTable";
import { PlansViewTabs } from "../Plans/components/PlansViewTabs";
import { usePlansTabCounters } from "../Plans/hooks/usePlansTabCounters";
import {
  EMPTY_FILTERS, type PlansFilters as Filters, type PlansView,
} from "../Plans/types/filters";
import type { PlansModalView } from "../Plans/types/modalView";
import { readPinnedView, writePinnedView } from "../Plans/utils/pinnedView";
import {
  filtersFromUrl, filtersToUrl,
} from "../Plans/utils/serializeFilters";
import { PipelineJobsSection } from "../Pipeline/components/PipelineJobsSection";
import {
  activePipelineCount, useJobBucketCounts,
} from "../Pipeline/hooks/useJobBucketCounts";
import {
  DirectivesTabsNav, type DirectivesTab,
} from "./components/DirectivesTabsNav";

const DIRECTIVE_ONLY: PlanKind[] = ["directive"];

/** Sección de pin de vista por defecto (localStorage). Independiente de
 *  /plans, /bugs y /feature-requests para que cada sección recuerde su tab. */
const PIN_SECTION = "directives";

/** Section para persistir el ViewMode (table|cards) en localStorage. */
const VIEW_MODE_SECTION = "directives";

const VALID_PAGE_TABS = new Set<DirectivesTab>(["list", "pipeline"]);

function parsePageTab(raw: string | null): DirectivesTab {
  return raw && VALID_PAGE_TABS.has(raw as DirectivesTab)
    ? (raw as DirectivesTab)
    : "list";
}

interface PageState {
  modalView: PlansModalView;
}

/** Listado dedicado de Plan(kind='directive'). Reusa la maquinaria de /plans
 *  fijando `kind_in=directive` server-side. Las directivas surgen
 *  automáticamente del cierre de planes BE con `notify_consumers=true`
 *  (routing inverso por consumed_services al close_plan), por eso no hay
 *  botón de creación manual: el detalle y las acciones (claim/start_work/
 *  update) reusan PlansModal. */
export function DirectivesPage() {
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
      setSp(filtersToUrl({ ...filtersFromUrl(sp), view: pinned }), {
        replace: true,
      });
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

  const [state, setState] = useState<PageState>({ modalView: null });
  const setKey = <K extends keyof PageState>(k: K, v: PageState[K]) =>
    setState((prev) => ({ ...prev, [k]: v }));

  // Preserva `tab` y `ui` de la URL: `filtersToUrl` arma un URLSearchParams
  // limpio y sin este merge un Enter en la barra de búsqueda dentro de la tab
  // Pipeline cae al listado (tab default). Mismo caso para el ViewMode.
  const preserveNonFilterParams = (prev: URLSearchParams, next: URLSearchParams) => {
    const tab = prev.get("tab");
    const ui = prev.get("ui");
    if (tab) next.set("tab", tab);
    if (ui) next.set("ui", ui);
    return next;
  };

  const handlePatchFilters = useCallback((patch: Partial<Filters>) => {
    setSp(
      (prev) => preserveNonFilterParams(
        prev, filtersToUrl({ ...filtersFromUrl(prev), ...patch }),
      ),
      { replace: true },
    );
  }, [setSp]);

  const handleResetFilters = useCallback(() => {
    setSp(
      (prev) => preserveNonFilterParams(prev, filtersToUrl(EMPTY_FILTERS)),
      { replace: true },
    );
  }, [setSp]);

  const { counts: tabCounts } = usePlansTabCounters(
    filters, DIRECTIVE_ONLY, "directives",
  );

  const tab = useMemo<DirectivesTab>(() => parsePageTab(sp.get("tab")), [sp]);
  const handleChangePageTab = useCallback((next: DirectivesTab) => {
    const nextSp = new URLSearchParams(sp);
    if (next === "list") nextSp.delete("tab");
    else nextSp.set("tab", next);
    setSp(nextSp, { replace: true });
  }, [sp, setSp]);

  const { counts: listCounters } = usePlansTabCounters(
    EMPTY_FILTERS, DIRECTIVE_ONLY, "directives-tabs",
  );
  const { counts: bucketCounts } = useJobBucketCounts();
  const pageTabCounts = {
    list: listCounters.active,
    pipeline: activePipelineCount(bucketCounts),
  };

  const isPipeline = tab === "pipeline";

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            {isPipeline ? "Jobs en el Pipeline" : "Directivas"}
          </h1>
          <p className="text-sm text-default-500 mt-1">
            {isPipeline ? (
              <>
                Bandejas de jobs (triage → diseño → feature) para las
                directivas. Resolvé los gates humanos: contestar preguntas,
                aprobar diseño, aprobar merge.
              </>
            ) : (
              <>
                To-dos generados automáticamente al cerrar planes BE con
                <code className="mx-1">notify_consumers=true</code>. Cada FE
                consumidor del backend recibe la directiva en su bandeja para
                integrar el changelog.
              </>
            )}
          </p>
        </div>
      </header>

      <Card shadow="sm" className="flex-1 min-h-0">
        <CardBody className="flex flex-col gap-4 h-full overflow-hidden">
          <div className="flex-shrink-0">
            <DirectivesTabsNav
              value={tab}
              onChange={handleChangePageTab}
              counts={pageTabCounts}
            />
          </div>

          {tab === "list" && (
            <>
              <div className="flex-shrink-0">
                <PlansSummaryTable
                  filters={filters}
                  kinds={DIRECTIVE_ONLY}
                  unitLabel="Directivas"
                  cacheNamespace="directives"
                  rightSlot={
                    <PlansFilters
                      filters={filters}
                      onPatch={handlePatchFilters}
                      onReset={handleResetFilters}
                      showKindFilter={false}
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
                    kindsOverride={DIRECTIVE_ONLY}
                    onSelectPlan={(id) =>
                      setKey("modalView", { kind: "detail", planId: id })}
                    tableId="directives-table"
                    columnDefaultOverrides={{ created_at: true }}
                  />
                ) : (
                  <PlansCards
                    filters={filters}
                    kindsOverride={DIRECTIVE_ONLY}
                    onSelectPlan={(id) =>
                      setKey("modalView", { kind: "detail", planId: id })}
                  />
                )}
              </div>
            </>
          )}

          {tab === "pipeline" && (
            <div className="flex-1 min-h-0 flex flex-col">
              <PipelineJobsSection
                variant="management"
                tableIdPrefix="pipeline-jobs-directives"
                viewModeSection="directives-pipeline"
                focusPlanId={filters.id ? Number(filters.id) : null}
                onOpenPlan={(planId) =>
                  setKey("modalView", { kind: "detail", planId })}
                filtersSlot={
                  <PlansFilters
                    filters={filters}
                    onPatch={handlePatchFilters}
                    onReset={handleResetFilters}
                    showKindFilter={false}
                    compact
                  />
                }
              />
            </div>
          )}
        </CardBody>
      </Card>

      <PlansModal
        view={state.modalView}
        onClose={() => setKey("modalView", null)}
        onSetView={(next) => setKey("modalView", next)}
      />
    </div>
  );
}
