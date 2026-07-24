import { Button } from "@heroui/button";
import { Card, CardBody } from "@heroui/card";
import { Plus } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useWorkspace } from "../../contexts/WorkspaceContext";
import { SprintsModal } from "./components/SprintsModal";
import { SprintsWorkspace } from "./components/SprintsWorkspace";
import type { SprintsFiltersState } from "./types/filters";
import type { PaneId } from "./types/pane";
import type { SprintsModalView } from "./types/modalView";
import type { SprintsViewState } from "./types/view";
import {
  movePane, patchPane, removePane, renamePane, setMinimized,
  sprintsStateFromUrl, sprintsStateToUrl, type SprintsUrlState,
} from "./utils/paneState";

interface PageState {
  modalView: SprintsModalView;
}

/** Página de sprints — multiplexor de panes (por ahora **oculto**: un solo
 *  pane, sin agregar más y sin toggle de layout). El state URL sigue
 *  soportando N panes para poder reabrirlo cuando la funcionalidad vuelva. */
export function SprintsPage() {
  const [sp, setSp] = useSearchParams();
  const state = useMemo<SprintsUrlState>(() => sprintsStateFromUrl(sp), [sp]);
  const { panes, view } = state;

  const [pageState, setPageState] = useState<PageState>({ modalView: null });
  const setKey = <K extends keyof PageState>(k: K, v: PageState[K]) =>
    setPageState((prev) => ({ ...prev, [k]: v }));

  // `setSp` en forma funcional en TODOS los writers: leer `sp` del closure
  // pierde updates cuando entran dos patches en el mismo tick.
  const writeState = useCallback(
    (update: (prev: SprintsUrlState) => SprintsUrlState) => {
      setSp((prev) => sprintsStateToUrl(update(sprintsStateFromUrl(prev))), {
        replace: true,
      });
    },
    [setSp],
  );

  const handlePatchPane = useCallback(
    (id: PaneId, patch: Partial<SprintsFiltersState>) => {
      writeState((prev) => patchPane(prev, id, patch));
    },
    [writeState],
  );

  const handlePatchView = useCallback(
    (patch: Partial<SprintsViewState>) => {
      writeState((prev) => ({ ...prev, view: { ...prev.view, ...patch } }));
    },
    [writeState],
  );

  // Crear sprint requiere MANAGE_SPRINT (o admin). El back hard-gatea —
  // acá solo escondemos el botón.
  const { isAdmin, has } = useWorkspace();
  const canCreate = isAdmin || has("manage_sprint") || has("manage_teams");

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-3">
      <header className="flex-shrink-0 flex items-baseline gap-3 min-w-0">
        <h1 className="text-xl font-bold text-foreground shrink-0">Sprints</h1>
        <p className="hidden sm:block text-xs text-default-500 truncate min-w-0">
          Objetivos del período · plans/tasks colgados de cada sprint vivo
        </p>

        {canCreate && (
          <span className="ml-auto shrink-0">
            <Button
              size="sm"
              color="primary"
              variant="flat"
              startContent={<Plus size={14} />}
              onPress={() => setKey("modalView", { kind: "create" })}
            >
              Crear sprint
            </Button>
          </span>
        )}
      </header>

      <Card shadow="sm" className="flex-1 min-h-0">
        <CardBody className="flex flex-col gap-2 h-full overflow-hidden p-2">
          <SprintsWorkspace
            panes={panes}
            view={view}
            onPatchView={handlePatchView}
            onPatchPane={handlePatchPane}
            onRemovePane={(id) =>
              writeState((prev) => removePane(prev, id))
            }
            onMovePane={(from, to) =>
              writeState((prev) => movePane(prev, from, to))
            }
            onRenamePane={(id, name) =>
              writeState((prev) => renamePane(prev, id, name))
            }
            onToggleMinimizePane={(id, minimized) =>
              writeState((prev) => setMinimized(prev, id, minimized))
            }
            onSelectSprint={(sprintId) =>
              setKey("modalView", { kind: "detail", sprintId })
            }
          />
        </CardBody>
      </Card>

      <SprintsModal
        view={pageState.modalView}
        onClose={() => setKey("modalView", null)}
      />
    </div>
  );
}
