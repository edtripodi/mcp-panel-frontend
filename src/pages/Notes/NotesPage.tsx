import { Button } from "@heroui/button";
import { Card, CardBody } from "@heroui/card";
import { Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ViewModeSwitch, parseViewMode, readStoredViewMode, writeStoredViewMode,
  type ViewMode,
} from "../../components/ViewModeSwitch";
import { NotesCards } from "./components/NotesCards";
import { NotesFilters } from "./components/NotesFilters";
import { NotesModal } from "./components/NotesModal";
import { NotesTable } from "./components/NotesTable";
import {
  EMPTY_FILTERS, type NotesFilters as Filters,
} from "./types/filters";
import type { NotesModalView } from "./types/modalView";
import {
  filtersFromUrl, filtersToUrl,
} from "./utils/serializeFilters";

const VIEW_MODE_SECTION = "notes";

interface PageState {
  modalView: NotesModalView;
}

export function NotesPage() {
  // URL = single source of truth de los filtros (regla 6, regla 1).
  const [sp, setSp] = useSearchParams();
  const filters = useMemo<Filters>(() => filtersFromUrl(sp), [sp]);
  const viewMode = useMemo(() => parseViewMode(sp.get("ui")), [sp]);

  // Seed inicial desde localStorage: si la URL no trae `?ui=`, aplicamos el
  // último modo elegido por el user en esta sección. Solo en mount — después
  // la URL manda. Mismo patrón que `readPinnedView` en Plans/Bugs/FR.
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

  const handlePatchFilters = useCallback((patch: Partial<Filters>) => {
    setSp(
      (prev) => filtersToUrl({ ...filtersFromUrl(prev), ...patch }),
      { replace: true },
    );
  }, [setSp]);

  const handleResetFilters = useCallback(() => {
    // Preservamos `?ui=` (es view-mode, no filtro).
    setSp((prev) => {
      const next = filtersToUrl(EMPTY_FILTERS);
      const ui = prev.get("ui");
      if (ui) next.set("ui", ui);
      return next;
    }, { replace: true });
  }, [setSp]);

  const handleSetViewMode = useCallback((next: ViewMode) => {
    writeStoredViewMode(VIEW_MODE_SECTION, next);
    setSp((prev) => {
      const params = new URLSearchParams(prev);
      if (next === "table") params.delete("ui");
      else params.set("ui", next);
      return params;
    }, { replace: true });
  }, [setSp]);

  const handleSelectNote = useCallback((id: number) => {
    setKey("modalView", { kind: "detail", noteId: id });
  }, []);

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
          <div className="flex-shrink-0 flex items-start justify-between gap-2 flex-wrap">
            <div className="flex-1 min-w-0">
              <NotesFilters
                filters={filters}
                onPatch={handlePatchFilters}
                onReset={handleResetFilters}
              />
            </div>
            <ViewModeSwitch value={viewMode} onChange={handleSetViewMode} />
          </div>
          <div className="flex-1 min-h-0">
            {viewMode === "table" ? (
              <NotesTable
                filters={filters}
                onSelectNote={handleSelectNote}
              />
            ) : (
              <NotesCards
                filters={filters}
                onSelectNote={handleSelectNote}
              />
            )}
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
