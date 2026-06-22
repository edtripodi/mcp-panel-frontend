import { Button } from "@heroui/button";
import { Card, CardBody } from "@heroui/card";
import { Bug, Plus } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { PlansFilters } from "./components/PlansFilters";
import { PlansModal } from "./components/PlansModal";
import { PlansTable } from "./components/PlansTable";
import { PlansViewTabs } from "./components/PlansViewTabs";
import { EMPTY_FILTERS, type PlansFilters as Filters } from "./types/filters";
import type { PlansModalView } from "./types/modalView";
import {
  filtersFromUrl, filtersToUrl,
} from "./utils/serializeFilters";

interface PageState {
  modalView: PlansModalView;
}

export function PlansPage() {
  // Regla 1: sin hooks custom — useSearchParams (built-in) + useMemo + useState.
  // Regla 6: la URL es el single source of truth de los filtros (derivado con
  // useMemo); el resto del estado UI vive en un único objeto.
  const [sp, setSp] = useSearchParams();
  const filters = useMemo<Filters>(() => filtersFromUrl(sp), [sp]);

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
          <h1 className="text-2xl font-bold text-foreground">Plans</h1>
          <p className="text-sm text-default-500 mt-1">
            Planes, tasks, bugs y directives del MCP. Vista global con filtros
            (persistidos en la URL).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            color="danger"
            variant="flat"
            startContent={<Bug size={16} />}
            onPress={() => setKey("modalView", { kind: "report_bug" })}
          >
            Reportar bug
          </Button>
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
            <PlansFilters
              filters={filters}
              onPatch={handlePatchFilters}
              onReset={handleResetFilters}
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
              onSelectPlan={(id) =>
                setKey("modalView", { kind: "detail", planId: id })}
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
