import { Button } from "@heroui/button";
import { Card, CardBody } from "@heroui/card";
import { Lightbulb } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { PlanKind } from "../../api/types";
import { PlansFilters } from "../Plans/components/PlansFilters";
import { PlansModal } from "../Plans/components/PlansModal";
import { PlansTable } from "../Plans/components/PlansTable";
import { PlansViewTabs } from "../Plans/components/PlansViewTabs";
import {
  EMPTY_FILTERS, type PlansFilters as Filters, type PlansView,
} from "../Plans/types/filters";
import type { PlansModalView } from "../Plans/types/modalView";
import { readPinnedView, writePinnedView } from "../Plans/utils/pinnedView";
import {
  filtersFromUrl, filtersToUrl,
} from "../Plans/utils/serializeFilters";

const FEATURE_REQUEST_ONLY: PlanKind[] = ["feature_request"];

/** Sección de pin de vista por defecto (localStorage). Independiente de
 *  /plans y /bugs para que cada sección recuerde su tab pinneada. */
const PIN_SECTION = "feature-requests";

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

  const [state, setState] = useState<PageState>({ modalView: null });
  const setKey = <K extends keyof PageState>(k: K, v: PageState[K]) =>
    setState((prev) => ({ ...prev, [k]: v }));

  const handlePatchFilters = useCallback((patch: Partial<Filters>) => {
    setSp(filtersToUrl({ ...filtersFromUrl(sp), ...patch }), { replace: true });
  }, [setSp, sp]);

  const handleResetFilters = useCallback(() => {
    setSp(filtersToUrl(EMPTY_FILTERS), { replace: true });
  }, [setSp]);

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            Feature requests
          </h1>
          <p className="text-sm text-default-500 mt-1">
            Pedidos de superficie nueva (endpoints, vistas, capacidades) sobre
            backends y frontends. No se auto-fixean — quedan como backlog para
            humano/PM.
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
              pinnedView={pinnedView}
              onTogglePin={handleTogglePin}
            />
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto">
            <PlansTable
              filters={filters}
              kindsOverride={FEATURE_REQUEST_ONLY}
              onSelectPlan={(id) =>
                setKey("modalView", { kind: "detail", planId: id })}
              tableId="feature-requests-table"
              columnDefaultOverrides={{ created_at: true }}
            />
          </div>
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
