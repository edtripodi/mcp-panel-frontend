import { Button } from "@heroui/button";
import { Card, CardBody } from "@heroui/card";
import { Lightbulb } from "lucide-react";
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
import { PlansSummaryTable } from "../Plans/components/PlansSummaryTable";
import { PipelineJobsSection } from "../Pipeline/components/PipelineJobsSection";
import { activePipelineCount } from "../Pipeline/hooks/useJobBucketCounts";
import { usePipelineSummary } from "../Pipeline/hooks/usePipelineSummary";
import {
  FeatureRequestsTabsNav, type FeatureRequestsTab,
} from "./components/FeatureRequestsTabsNav";

const FEATURE_REQUEST_ONLY: PlanKind[] = ["feature_request"];

/** Sección de pin de vista por defecto (localStorage). Independiente de
 *  /plans y /bugs para que cada sección recuerde su tab pinneada. */
const PIN_SECTION = "feature-requests";

/** Section para persistir el ViewMode (table|cards) en localStorage. */
const VIEW_MODE_SECTION = "feature-requests";

const VALID_TABS = new Set<FeatureRequestsTab>(["list", "pipeline"]);

function parseTab(raw: string | null): FeatureRequestsTab {
  return raw && VALID_TABS.has(raw as FeatureRequestsTab)
    ? (raw as FeatureRequestsTab)
    : "list";
}

interface PageState {
  modalView: PlansModalView;
}

/** Listado dedicado de Plan(kind='feature_request'). Reusa la maquinaria
 *  de /plans (filtros, view tabs, tabla con cursor pagination + ACL) fijando
 *  `kind_in=feature_request` server-side. Alta vía
 *  `POST /api/management/feature-requests` (EndpointDoc 2044). Detail y
 *  acciones reusan PlansModal/PlanActions (incluye reclassify cuando hay cap). */
export function FeatureRequestsPage() {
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
    filters, FEATURE_REQUEST_ONLY, "feature_requests",
  );

  const tab = useMemo<FeatureRequestsTab>(() => parseTab(sp.get("tab")), [sp]);
  const handleChangeTab = useCallback((next: FeatureRequestsTab) => {
    const nextSp = new URLSearchParams(sp);
    if (next === "list") nextSp.delete("tab");
    else nextSp.set("tab", next);
    setSp(nextSp, { replace: true });
  }, [sp, setSp]);

  // Chip Pipeline del listado → chooser modal. `navigateToPipelineTab` es el
  // comportamiento clásico (navegar a la tab Pipeline top-level), que el
  // chooser consume vía `onOpenPipelineTab` para la opción "Abrir Pipeline".
  const navigateToPipelineTab = useCallback((planId: number) => {
    setSp((prev) => {
      const params = new URLSearchParams(prev);
      params.set("tab", "pipeline");
      params.set("id", String(planId));
      return params;
    }, { replace: true });
  }, [setSp]);

  // Counters de las 2 tabs. `list` = FRs activos (open, no finalizados).
  // `pipeline` = pipeline jobs cross-etapa no terminales (bucket "en curso" +
  // "esperando respuesta" + "necesita humano"). Client-side hasta que cierre
  // FR #1876 (aggregate BE).
  const { counts: listCounters } = usePlansTabCounters(
    EMPTY_FILTERS, FEATURE_REQUEST_ONLY, "feature-requests-tabs",
  );
  const { counts: bucketCounts } = usePipelineSummary("feature_request");
  const pageTabCounts = {
    list: listCounters.active,
    pipeline: activePipelineCount(bucketCounts),
  };

  const isPipeline = tab === "pipeline";

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3 flex-shrink-0">
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold text-foreground">
            {isPipeline ? "Jobs en el Pipeline" : "Feature requests"}
          </h1>
          <p className="text-sm text-default-500 mt-1">
            {isPipeline ? (
              <>
                Bandejas de jobs (triage → diseño → feature) para los feature
                requests. Resolvé los gates humanos: contestar preguntas,
                aprobar diseño, aprobar merge.
              </>
            ) : (
              <>
                Pedidos de superficie nueva (endpoints, vistas, capacidades) sobre
                backends y frontends. Se auto-ejecutan por el pipeline (triage →
                diseño → feature). El tab <strong>Listado</strong> muestra los FRs
                como planes (con el chip Pipeline por fila); <strong>Pipeline</strong>
                {" "}muestra las bandejas de jobs directamente para resolver los
                gates humanos.
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            color="success"
            variant="flat"
            startContent={<Lightbulb size={16} />}
            onPress={() =>
              setKey("modalView", { kind: "create_feature_request" })}
          >
            Crear feature request
          </Button>
        </div>
      </header>

      <Card shadow="sm" className="flex-1 min-h-0">
        <CardBody className="flex flex-col gap-4 h-full overflow-hidden">
          <div className="flex-shrink-0">
            <FeatureRequestsTabsNav
              value={tab}
              onChange={handleChangeTab}
              counts={pageTabCounts}
            />
          </div>

          {tab === "list" && (
            <>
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
                      showXlsxExport={false}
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
                    onSelectPlan={(id) =>
                      setKey("modalView", { kind: "detail", planId: id })}
                    onOpenFlow={(planId, pipeline) => setKey(
                      "modalView",
                      { kind: "pipeline_chooser", planId, pipeline },
                    )}
                    tableId="feature-requests-table"
                    columnDefaultOverrides={{ created_at: true, pipeline: true }}
                  />
                ) : (
                  <PlansCards
                    filters={filters}
                    kindsOverride={FEATURE_REQUEST_ONLY}
                    onSelectPlan={(id) =>
                      setKey("modalView", { kind: "detail", planId: id })}
                    onOpenFlow={(planId, pipeline) => setKey(
                      "modalView",
                      { kind: "pipeline_chooser", planId, pipeline },
                    )}
                  />
                )}
              </div>
            </>
          )}

          {tab === "pipeline" && (
            <PipelineJobsSection
              variant="management"
              planKindFilter="feature_request"
              tableIdPrefix="pipeline-jobs-frs"
              viewModeSection="feature-requests-pipeline"
              focusPlanId={filters.id ? Number(filters.id) : null}
              onOpenPlan={(planId) =>
                setKey("modalView", { kind: "detail", planId })}
              filtersSlot={
                <PlansFilters
                  filters={filters}
                  onPatch={handlePatchFilters}
                  onReset={handleResetFilters}
                  showKindFilter={false}
                  showXlsxExport={false}
                  awaitingConfig={{
                    kinds: FEATURE_REQUEST_ONLY,
                    cacheNamespace: "feature_requests",
                  }}
                  compact
                />
              }
            />
          )}
        </CardBody>
      </Card>

      <PlansModal
        view={state.modalView}
        onClose={() => setKey("modalView", null)}
        onSetView={(next) => setKey("modalView", next)}
        onOpenPipelineTab={navigateToPipelineTab}
      />
    </div>
  );
}
