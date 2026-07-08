import { Button } from "@heroui/button";
import { Card, CardBody } from "@heroui/card";
import { Plus } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useWorkspace } from "../../contexts/WorkspaceContext";
import { SprintsFilters } from "./components/SprintsFilters";
import { SprintsGantt } from "./components/SprintsGantt";
import { SprintsModal } from "./components/SprintsModal";
import { SprintsViewTabs } from "./components/SprintsViewTabs";
import {
  EMPTY_SPRINTS_FILTERS, SPRINTS_VIEW_STATUSES,
  type SprintsFiltersState, type SprintsView,
} from "./types/filters";
import type { SprintsModalView } from "./types/modalView";
import { filtersFromUrl, filtersToUrl } from "./utils/serializeFilters";

interface PageState {
  modalView: SprintsModalView;
}

export function SprintsPage() {
  const [sp, setSp] = useSearchParams();
  const filters = useMemo<SprintsFiltersState>(() => filtersFromUrl(sp), [sp]);

  const [state, setState] = useState<PageState>({ modalView: null });
  const setKey = <K extends keyof PageState>(k: K, v: PageState[K]) =>
    setState((prev) => ({ ...prev, [k]: v }));

  const handlePatchFilters = useCallback(
    (patch: Partial<SprintsFiltersState>) => {
      setSp(
        (prev) => filtersToUrl({ ...filtersFromUrl(prev), ...patch }),
        { replace: true },
      );
    },
    [setSp],
  );

  const handleResetFilters = useCallback(() => {
    setSp(filtersToUrl(EMPTY_SPRINTS_FILTERS), { replace: true });
  }, [setSp]);

  const handleChangeView = useCallback((next: SprintsView) => {
    const allowed = SPRINTS_VIEW_STATUSES[next] as readonly string[];
    setSp(
      (prev) => {
        const current = filtersFromUrl(prev);
        // Si el status seleccionado no aplica a la nueva vista, se limpia
        // (evita "filtro fantasma" que devuelve lista vacía sin feedback).
        const nextStatus = current.status && allowed.includes(current.status)
          ? current.status
          : "";
        return filtersToUrl({ ...current, view: next, status: nextStatus });
      },
      { replace: true },
    );
  }, [setSp]);

  // Crear sprint requiere MANAGE_SPRINT (o admin). El back hard-gatea —
  // acá solo escondemos el botón.
  const { isAdmin, has } = useWorkspace();
  const canCreate = isAdmin || has("manage_sprint") || has("manage_teams");

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Sprints</h1>
          <p className="text-sm text-default-500 mt-1">
            Objetivos del período + plans/tasks que cuelgan. Cada Plan/Task
            con kind plan|task tiene que linkearse a un sprint vivo.
          </p>
        </div>
        {canCreate && (
          <Button
            size="sm"
            color="primary"
            variant="flat"
            startContent={<Plus size={16} />}
            onPress={() => setKey("modalView", { kind: "create" })}
          >
            Crear sprint
          </Button>
        )}
      </header>

      <Card shadow="sm" className="flex-1 min-h-0">
        <CardBody className="flex flex-col gap-4 h-full overflow-hidden">
          <div className="flex-shrink-0">
            <SprintsFilters
              filters={filters}
              onPatch={handlePatchFilters}
              onReset={handleResetFilters}
            />
          </div>
          <div className="flex-shrink-0">
            <SprintsViewTabs
              value={filters.view}
              onChange={handleChangeView}
            />
          </div>
          <div className="flex-1 min-h-0">
            <SprintsGantt
              filters={filters}
              onPatchFilters={handlePatchFilters}
              onSelectSprint={(id) =>
                setKey("modalView", { kind: "detail", sprintId: id })}
            />
          </div>
        </CardBody>
      </Card>

      <SprintsModal
        view={state.modalView}
        onClose={() => setKey("modalView", null)}
      />
    </div>
  );
}
