import { Button } from "@heroui/button";
import { Card, CardBody } from "@heroui/card";
import { MessageSquare, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AppTooltip } from "../../components/ChartTooltipCard";
import {
  ViewModeSwitch, parseViewMode, readStoredViewMode, writeStoredViewMode,
  type ViewMode,
} from "../../components/ViewModeSwitch";
import { useWorkspace } from "../../contexts/WorkspaceContext";
import { IdeasCards } from "./components/IdeasCards";
import { IdeasFilters } from "./components/IdeasFilters";
import { IdeasModal } from "./components/IdeasModal";
import { IdeasSummaryStrip } from "./components/IdeasSummaryStrip";
import { IdeasTable } from "./components/IdeasTable";
import type { IdeaModalView } from "./types/modalView";
import {
  EMPTY_FILTERS, type IdeaFilters,
} from "./types/filters";
import {
  filtersFromUrl, filtersToUrl,
} from "./utils/serializeFilters";

const VIEW_MODE_SECTION = "ideas";
const VIEW_MODE_DEFAULT: ViewMode = "cards";

interface PageState {
  modalView: IdeaModalView;
}

/** Página `/ideas` — Pileta de descubrimiento (directiva #1912).
 *
 *  Layout patrón NotesPage: cabecera fija con CTAs + card `flex-1 min-h-0`
 *  que envuelve filtros + summary strip + view (tabla/cards). El strip
 *  consume `GET /ideas/summary_by_status` (FR MCP #1936) — chips por status
 *  clickeables que aplican el filter `status` en URL. */
export function IdeasPage() {
  const { workspace } = useWorkspace();
  // El intake requiere elegir `fe_project_slug` en el form; la cap `create_idea`
  // se evalúa por-scope. El botón del header se habilita si el user tiene la
  // cap en algún scope — el form ya lo obliga a elegir el FE concreto y el
  // server revalida en el POST.
  const canCreate = Object.values(workspace.effective_capabilities)
    .some((caps) => caps.includes("create_idea"));

  const [sp, setSp] = useSearchParams();
  const filters = useMemo<IdeaFilters>(() => filtersFromUrl(sp), [sp]);
  const viewMode = useMemo(
    () => parseViewMode(sp.get("ui"), VIEW_MODE_DEFAULT), [sp],
  );

  useEffect(() => {
    if (sp.has("ui")) return;
    const stored = readStoredViewMode(VIEW_MODE_SECTION);
    if (stored && stored !== VIEW_MODE_DEFAULT) {
      const params = new URLSearchParams(sp);
      params.set("ui", stored);
      setSp(params, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [state, setState] = useState<PageState>({ modalView: null });
  const setKey = <K extends keyof PageState>(k: K, v: PageState[K]) =>
    setState((prev) => ({ ...prev, [k]: v }));

  const handlePatchFilters = useCallback((patch: Partial<IdeaFilters>) => {
    setSp(
      (prev) => {
        const next = filtersToUrl({ ...filtersFromUrl(prev), ...patch });
        const ui = prev.get("ui");
        if (ui) next.set("ui", ui);
        return next;
      },
      { replace: true },
    );
  }, [setSp]);

  const handleResetFilters = useCallback(() => {
    setSp((prev) => {
      const next = filtersToUrl(EMPTY_FILTERS);
      const ui = prev.get("ui");
      if (ui) next.set("ui", ui);
      return next;
    }, { replace: true });
  }, [setSp]);

  const handleSetViewMode = useCallback((next: ViewMode) => {
    writeStoredViewMode(VIEW_MODE_SECTION, next, VIEW_MODE_DEFAULT);
    setSp((prev) => {
      const params = new URLSearchParams(prev);
      if (next === VIEW_MODE_DEFAULT) params.delete("ui");
      else params.set("ui", next);
      return params;
    }, { replace: true });
  }, [setSp]);

  const handleSelectIdea = useCallback((id: number) => {
    setKey("modalView", { kind: "detail", ideaId: id });
  }, []);

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Ideas</h1>
          <p className="text-sm text-default-500 mt-1">
            Pileta de descubrimiento — asesores cargan ideas crudas, Product
            triagea (promover a features, descartar o marcar duplicada).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <AppTooltip
            variant="action"
            title="Necesitás la capability create_idea para cargar ideas"
            isDisabled={canCreate}
          >
            <Button
              size="sm"
              variant="flat"
              color="secondary"
              startContent={<MessageSquare size={16} />}
              isDisabled={!canCreate}
              onPress={() => setKey("modalView", { kind: "create" })}
            >
              Cargar con IA
            </Button>
          </AppTooltip>
          <AppTooltip
            variant="action"
            title="Necesitás la capability create_idea para cargar ideas"
            isDisabled={canCreate}
          >
            <Button
              size="sm"
              color="primary"
              variant="flat"
              startContent={<Plus size={16} />}
              isDisabled={!canCreate}
              onPress={() => setKey("modalView", { kind: "create" })}
            >
              Nueva idea
            </Button>
          </AppTooltip>
        </div>
      </header>

      <Card shadow="sm" className="flex-1 min-h-0">
        <CardBody className="flex flex-col gap-4 h-full overflow-hidden">
          <div className="flex-shrink-0 flex items-start justify-between gap-2 flex-wrap">
            <div className="flex-1 min-w-0">
              <IdeasFilters
                filters={filters}
                onPatch={handlePatchFilters}
                onReset={handleResetFilters}
              />
            </div>
            <ViewModeSwitch value={viewMode} onChange={handleSetViewMode} />
          </div>

          <IdeasSummaryStrip
            filters={filters}
            onPatch={handlePatchFilters}
          />

          <div className="flex-1 min-h-0">
            {viewMode === "table" ? (
              <IdeasTable
                filters={filters}
                onSelectIdea={handleSelectIdea}
              />
            ) : (
              <IdeasCards
                filters={filters}
                onSelectIdea={handleSelectIdea}
              />
            )}
          </div>
        </CardBody>
      </Card>

      <IdeasModal
        view={state.modalView}
        onClose={() => setKey("modalView", null)}
        onSwitchView={(next) => setKey("modalView", next)}
      />
    </div>
  );
}
