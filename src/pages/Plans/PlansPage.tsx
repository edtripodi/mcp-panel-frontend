import { Button } from "@heroui/button";
import { Card, CardBody } from "@heroui/card";
import { Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { PlanKind } from "../../api/types";
import {
  ViewModeSwitch, parseViewMode, readStoredViewMode, writeStoredViewMode,
  type ViewMode,
} from "../../components/ViewModeSwitch";
import { PlansCards } from "./components/PlansCards";
import { PlansFilters } from "./components/PlansFilters";
import { PlansModal } from "./components/PlansModal";
import { PlansSummaryTable } from "./components/PlansSummaryTable";
import { PlansTable } from "./components/PlansTable";
import { PlansViewTabs } from "./components/PlansViewTabs";
import {
  PlansPageTabsNav, type PlansPageTab,
} from "./components/PlansPageTabsNav";
import { usePlansTabCounters } from "./hooks/usePlansTabCounters";
import {
  EMPTY_FILTERS, type PlansFilters as Filters, type PlansView,
} from "./types/filters";
import type { PlansModalView } from "./types/modalView";
import { readPinnedView, writePinnedView } from "./utils/pinnedView";
import {
  filtersFromUrl, filtersToUrl,
} from "./utils/serializeFilters";
import {
  activePipelineCount, useJobBucketCounts,
} from "../Pipeline/hooks/useJobBucketCounts";
import { PipelineView } from "../Sandbox/views/PipelineView";

/** Sección para namespacing del pin de vista por defecto en localStorage. */
const PIN_SECTION = "plans";

/** Section para persistir el ViewMode (table|cards) en localStorage. */
const VIEW_MODE_SECTION = "plans";

const VALID_PAGE_TABS = new Set<PlansPageTab>(["list", "pipeline"]);

function parsePageTab(raw: string | null): PlansPageTab {
  return raw && VALID_PAGE_TABS.has(raw as PlansPageTab)
    ? (raw as PlansPageTab)
    : "list";
}

/** Kinds que viven en /plans. Bugs, feature_requests y directivas tienen su
 *  propia sección dedicada — esta página queda restringida a plan + task. */
const PLAN_KINDS_ONLY: PlanKind[] = ["plan", "task"];

/** Calcula el override de kinds para `/plans`. Siempre forzamos a plan+task,
 *  incluso en `finalized`: las otras secciones (Bugs / Features / Directivas)
 *  manejan sus propios finalizados. Si el user eligió kinds en el filtro
 *  avanzado, intersectamos con el set permitido; si queda vacío, caemos al
 *  set completo para no terminar sin filtro. */
function computeKindsOverride(filters: Filters): PlanKind[] {
  if (filters.kinds.length === 0) return PLAN_KINDS_ONLY;
  const allowed = filters.kinds.filter((k) => PLAN_KINDS_ONLY.includes(k));
  return allowed.length > 0 ? allowed : PLAN_KINDS_ONLY;
}

interface PageState {
  modalView: PlansModalView;
}

export function PlansPage() {
  // Regla 1: sin hooks custom — useSearchParams (built-in) + useMemo + useState.
  // Regla 6: la URL es el single source of truth de los filtros (derivado con
  // useMemo); el resto del estado UI vive en un único objeto.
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

  // Tab pinneada (vista por defecto, localStorage por sección). Pinnear no
  // cambia la vista actual: solo siembra el default del próximo load (efecto
  // de mount de abajo). El estado vive acá para resaltar el ícono al togglear.
  const [pinnedView, setPinnedView] = useState<PlansView | null>(
    () => readPinnedView(PIN_SECTION),
  );
  const handleTogglePin = (view: PlansView) => {
    const next = pinnedView === view ? null : view;
    writePinnedView(PIN_SECTION, next);
    setPinnedView(next);
  };

  // Seed inicial: si la URL no trae `view` explícito y hay pin, arrancamos en
  // la tab pinneada. Solo en mount — después la URL manda.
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
  // limpio y sin este merge el usuario que hace Enter en el input de búsqueda
  // dentro de la tab Pipeline cae al listado (tab default) — mismo caso para
  // ViewMode.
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

  const kindsOverride = useMemo(() => computeKindsOverride(filters), [filters]);
  const { counts: tabCounts } = usePlansTabCounters(
    filters, kindsOverride, "plans",
  );

  const tab = useMemo<PlansPageTab>(() => parsePageTab(sp.get("tab")), [sp]);
  const handleChangePageTab = useCallback((next: PlansPageTab) => {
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

  const { counts: listCounters } = usePlansTabCounters(
    EMPTY_FILTERS, PLAN_KINDS_ONLY, "plans-tabs",
  );
  const { counts: bucketCounts } = useJobBucketCounts();
  const pageTabCounts = {
    list: listCounters.active,
    pipeline: activePipelineCount(bucketCounts),
  };

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Plans</h1>
          <p className="text-sm text-default-500 mt-1">
            Planes y tasks del MCP. Bugs, directivas y feature requests viven
            en sus propias secciones. Vista global con filtros (persistidos en
            la URL).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            color="primary"
            variant="flat"
            startContent={<Plus size={16} />}
            onPress={() => setKey("modalView", { kind: "create" })}
          >
            Crear plan
          </Button>
        </div>
      </header>

      <Card shadow="sm" className="flex-1 min-h-0">
        <CardBody className="flex flex-col gap-4 h-full overflow-hidden">
          <div className="flex-shrink-0">
            <PlansPageTabsNav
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
                  kinds={kindsOverride}
                  unitLabel="Plans"
                  cacheNamespace="plans"
                  rightSlot={
                    <PlansFilters
                      filters={filters}
                      onPatch={handlePatchFilters}
                      onReset={handleResetFilters}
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
                    kindsOverride={kindsOverride}
                    onSelectPlan={(id) =>
                      setKey("modalView", { kind: "detail", planId: id })}
                    onOpenFlow={(planId, pipeline) => setKey(
                      "modalView",
                      { kind: "pipeline_chooser", planId, pipeline },
                    )}
                  />
                ) : (
                  <PlansCards
                    filters={filters}
                    kindsOverride={kindsOverride}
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
            <div className="flex-1 min-h-0 flex flex-col">
              <PipelineView
                variant="management"
                useUrlState={false}
                hideActivityTab
                focusPlanId={filters.id ? Number(filters.id) : null}
                filtersSlot={
                  <PlansFilters
                    filters={filters}
                    onPatch={handlePatchFilters}
                    onReset={handleResetFilters}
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
        onOpenPipelineTab={navigateToPipelineTab}
      />
    </div>
  );
}
