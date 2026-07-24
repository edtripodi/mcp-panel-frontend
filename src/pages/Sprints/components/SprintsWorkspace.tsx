import { useEffect, useState } from "react";
import { LogsPaneGrid } from "../../Logs/components/LogsPaneGrid";
import type { SprintsFiltersState } from "../types/filters";
import type { PaneId, PaneIdentity } from "../types/pane";
import type { SprintsViewState } from "../types/view";
import {
  DEFAULT_SPRINTS_LAYOUT,
  readSprintsLayout, writeSprintsLayout,
  type SprintsLayout,
} from "../utils/layoutStorage";
import { SprintPane } from "./SprintPane";

export interface SprintsWorkspaceProps {
  panes: readonly PaneIdentity[];
  view: SprintsViewState;
  onPatchView: (patch: Partial<SprintsViewState>) => void;
  onPatchPane: (id: PaneId, patch: Partial<SprintsFiltersState>) => void;
  onRemovePane: (id: PaneId) => void;
  onMovePane: (from: PaneId, to: PaneId) => void;
  onRenamePane: (id: PaneId, name: string) => void;
  onToggleMinimizePane: (id: PaneId, minimized: boolean) => void;
  onSelectSprint: (sprintId: number) => void;
}

/** Dueño del layout del multiplexor. Reusa `LogsPaneGrid` para el reparto
 *  visual (apilado / grilla, zoom, minimizados como rails) y le pasa un
 *  `SprintPane` por identidad. */
export function SprintsWorkspace({
  panes, view, onPatchView,
  onPatchPane, onRemovePane, onMovePane, onRenamePane, onToggleMinimizePane,
  onSelectSprint,
}: SprintsWorkspaceProps) {
  const [layout, setLayoutRaw] = useState<SprintsLayout>(readSprintsLayout);

  // Persistir cada cambio del layout en localStorage. El único mutador del
  // layout está encapsulado acá — `setLayout` toma el patch, guarda y setea.
  const setLayout = (
    update: SprintsLayout | ((prev: SprintsLayout) => SprintsLayout),
  ) => {
    setLayoutRaw((prev) => {
      const next = typeof update === "function"
        ? (update as (p: SprintsLayout) => SprintsLayout)(prev)
        : update;
      writeSprintsLayout(next);
      return next;
    });
  };

  // Pane con foco (para "activo": borde en la window bar). Con un solo pane
  // no se marca nada — no hay ambigüedad y el borde sería ruido permanente.
  const [activePaneRaw, setActivePane] = useState<PaneId | null>(null);
  const activePane: PaneId | null =
    activePaneRaw && panes.some((p) => p.id === activePaneRaw)
      ? activePaneRaw : null;

  // Si el pane activo se cierra, quedaba colgando el ID; el clamp lo maneja
  // arriba con `activePane`. Al bajar a 1 pane, el foco visual desaparece
  // (no hace falta explicitarlo, la prop `isActive` cae solo).
  useEffect(() => {
    if (activePaneRaw && !panes.some((p) => p.id === activePaneRaw)) {
      setActivePane(null);
    }
  }, [panes, activePaneRaw]);

  return (
    <div className="flex flex-col h-full min-h-0">
      <LogsPaneGrid
        layout={view.layout}
        zoomedId={view.zoom}
        activeId={activePane ?? (panes[0]?.id ?? null)}
        gridCol={layout.gridCol}
        onGridColChange={(gridCol) =>
          setLayout((prev) => ({ ...prev, gridCol }))
        }
        gridRow={layout.gridRow}
        onGridRowChange={(gridRow) =>
          setLayout((prev) => ({ ...prev, gridRow }))
        }
        panes={panes.map((pane, index) => ({
          id: pane.id,
          minimized: pane.minimized,
          // `key={pane.id}` — la identidad estable garantiza que reordenar no
          // destruya el estado interno del Gantt (expansiones, grupos
          // colapsados). Sin esto, React reconcilia por índice y el contenido
          // "salta" al slot vacío al mover.
          node: (
            <SprintPane
              key={pane.id}
              id={pane.id}
              index={index + 1}
              name={pane.name}
              onRename={(next) => onRenamePane(pane.id, next)}
              filters={pane.filters}
              onPatchFilters={(patch) => onPatchPane(pane.id, patch)}
              onSelectSprint={onSelectSprint}
              minimized={pane.minimized}
              onToggleMinimize={() =>
                onToggleMinimizePane(pane.id, !pane.minimized)
              }
              isZoomed={view.zoom === pane.id}
              onToggleZoom={() =>
                onPatchView({ zoom: view.zoom === pane.id ? "" : pane.id })
              }
              onClose={
                panes.length > 1 ? () => onRemovePane(pane.id) : undefined
              }
              // Colapsado por zoom de otro: rendea sólo el chrome, sigue
              // MONTADO (el `useState` interno del Gantt sobrevive).
              isCollapsed={view.zoom !== "" && view.zoom !== pane.id}
              isActive={panes.length > 1 && activePane === pane.id}
              onActivate={() => setActivePane(pane.id)}
              onMove={
                panes.length > 1
                  ? (from, to) => onMovePane(from, to)
                  : undefined
              }
              paneCount={panes.length}
            />
          ),
        }))}
      />
    </div>
  );
}

export { DEFAULT_SPRINTS_LAYOUT };
