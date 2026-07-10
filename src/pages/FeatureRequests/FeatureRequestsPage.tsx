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
import { PlansSummaryTable } from "../Plans/components/PlansSummaryTable";
import { GroupBySelector, type GroupByMode } from "./components/GroupBySelector";

const FEATURE_REQUEST_ONLY: PlanKind[] = ["feature_request"];

const VALID_GROUP_MODES = new Set<GroupByMode>([
  "none", "scope", "team", "sprint",
]);

/** Default cuando la URL no trae `?group=` (o trae un valor inválido).
 *  `scope` es la vista más útil para PMs: agrupa los feature requests por
 *  service/frontend del scope. Al ser default implícito, la URL queda
 *  limpia (`/feature-requests`) cuando estamos en este modo. */
const DEFAULT_GROUP_BY: GroupByMode = "scope";

function groupByFromUrl(sp: URLSearchParams): GroupByMode {
  const raw = sp.get("group");
  return raw && VALID_GROUP_MODES.has(raw as GroupByMode)
    ? (raw as GroupByMode)
    : DEFAULT_GROUP_BY;
}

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
    setSp(
      (prev) => filtersToUrl({ ...filtersFromUrl(prev), ...patch }),
      { replace: true },
    );
  }, [setSp]);

  const handleResetFilters = useCallback(() => {
    // `?group=` es view-mode (no filtro): sobrevive al reset, igual que la
    // tab de view en PlansViewTabs. El default (scope) no se escribe en URL,
    // así que solo lo preservamos cuando difiere del default.
    const next = filtersToUrl(EMPTY_FILTERS);
    const group = sp.get("group");
    if (
      group && VALID_GROUP_MODES.has(group as GroupByMode)
      && group !== DEFAULT_GROUP_BY
    ) {
      next.set("group", group);
    }
    setSp(next, { replace: true });
  }, [setSp, sp]);

  // Group-by es view-mode (no filtro): vive en su propia key `?group=` para no
  // pasar por PlansFilters ni serializeFilters. `reset` no lo limpia — coherente
  // con `view`, que tampoco se resetea desde el botón de filtros. El default
  // (scope) mantiene la URL limpia; cualquier otro modo (incluido `none`) se
  // escribe explícito.
  const groupBy = useMemo<GroupByMode>(() => groupByFromUrl(sp), [sp]);

  const handleChangeGroupBy = useCallback((next: GroupByMode) => {
    const nextSp = new URLSearchParams(sp);
    if (next === DEFAULT_GROUP_BY) nextSp.delete("group");
    else nextSp.set("group", next);
    setSp(nextSp, { replace: true });
  }, [sp, setSp]);

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3 flex-shrink-0">
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold text-foreground">
            Feature requests
          </h1>
          <p className="text-sm text-default-500 mt-1">
            Pedidos de superficie nueva (endpoints, vistas, capacidades) sobre
            backends y frontends. Se auto-ejecutan por el pipeline (triage →
            diseño → feature). Usá la tab <strong>Esperando</strong> para ver
            los que necesitan tu respuesta, y abrí el detalle → tab
            {" "}
            <strong>Feature flow</strong> para contestar preguntas o aprobar
            el merge.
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
          <div className="flex flex-col gap-4 flex-shrink-0">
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
            />
            <PlansSummaryTable
              filters={filters}
              kinds={FEATURE_REQUEST_ONLY}
              unitLabel="FR"
              cacheNamespace="feature_requests"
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
          <div className="flex justify-end flex-shrink-0">
            <GroupBySelector
              value={groupBy}
              onChange={handleChangeGroupBy}
            />
          </div>
          <div className="flex-1 min-h-0">
            <PlansTable
              filters={filters}
              kindsOverride={FEATURE_REQUEST_ONLY}
              onSelectPlan={(id) =>
                setKey("modalView", { kind: "detail", planId: id })}
              tableId="feature-requests-table"
              columnDefaultOverrides={{ created_at: true, pipeline: true }}
              groupBy={groupBy === "none" ? undefined : groupBy}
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
