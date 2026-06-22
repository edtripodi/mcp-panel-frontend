import { Button } from "@heroui/button";
import { Card, CardBody } from "@heroui/card";
import { Plus } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { NotesFilters } from "./components/NotesFilters";
import { NotesModal } from "./components/NotesModal";
import { NotesTable } from "./components/NotesTable";
import { NotesViewTabs } from "./components/NotesViewTabs";
import {
  EMPTY_FILTERS, type NotesFilters as Filters,
} from "./types/filters";
import type { NotesModalView } from "./types/modalView";
import {
  filtersFromUrl, filtersToUrl,
} from "./utils/serializeFilters";

interface PageState {
  modalView: NotesModalView;
}

export function NotesPage() {
  // URL = single source of truth de los filtros (regla 6, regla 1).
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
          <h1 className="text-2xl font-bold text-foreground">Notas</h1>
          <p className="text-sm text-default-500 mt-1">
            Mini-inbox personal de recordatorios. Una nota es liviana: no vive
            en un scope, no se edita una vez creada (solo archive/delete).
          </p>
        </div>
        <Button
          size="sm"
          color="primary"
          variant="flat"
          startContent={<Plus size={16} />}
          onPress={() => setKey("modalView", { kind: "create" })}
        >
          Crear nota
        </Button>
      </header>

      <Card shadow="sm" className="flex-1 min-h-0">
        <CardBody className="flex flex-col gap-4 h-full overflow-hidden">
          <div className="flex-shrink-0">
            <NotesFilters
              filters={filters}
              onPatch={handlePatchFilters}
              onReset={handleResetFilters}
            />
          </div>
          <div className="flex-shrink-0">
            <NotesViewTabs
              value={filters.view}
              onChange={(v) => handlePatchFilters({ view: v })}
            />
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto">
            <NotesTable
              filters={filters}
              onSelectNote={(id) =>
                setKey("modalView", { kind: "detail", noteId: id })}
            />
          </div>
        </CardBody>
      </Card>

      <NotesModal
        view={state.modalView}
        onClose={() => setKey("modalView", null)}
      />
    </div>
  );
}
