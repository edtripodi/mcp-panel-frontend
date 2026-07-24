import { useCallback, useState } from "react";
import { LogsTerminalWindowBar } from "../../Logs/components/LogsTerminal/LogsTerminalWindowBar";
import {
  EMPTY_SPRINTS_FILTERS, type SprintsFiltersState,
} from "../types/filters";
import type { PaneId } from "../types/pane";
import { defaultPaneName } from "../utils/paneIdentity";
import { SprintsGantt } from "./SprintsGantt";
import { SprintsMenuBar } from "./SprintsMenuBar";

export interface SprintPaneProps {
  /** Identidad estable del pane (URL). Payload del drag y discriminante del
   *  reorden — no depende de la posición. */
  id: PaneId;
  /** Posición visible (1-based) dentro del workspace. Se muestra en `[N]`
   *  y en el nombre default; **no** es identidad. */
  index: number;
  /** Nombre custom (vacío ⇒ default `Sprints N`). */
  name: string;
  onRename: (next: string) => void;
  filters: SprintsFiltersState;
  onPatchFilters: (patch: Partial<SprintsFiltersState>) => void;
  onSelectSprint: (sprintId: number) => void;
  /** Estado propio del pane — ortogonal al zoom. Al minimizar, el pane se
   *  reduce al chrome pero **sigue montado**: el estado interno del Gantt
   *  (expansiones, grupos colapsados) sobrevive. */
  minimized: boolean;
  onToggleMinimize: () => void;
  isZoomed: boolean;
  onToggleZoom: () => void;
  /** Ausente ⇒ el pane no se puede cerrar (es el único). */
  onClose?: () => void;
  /** Otro pane está maximizado: éste se rendea como rail. */
  isCollapsed?: boolean;
  /** Foco visual: destaca la barra con el color primario. */
  isActive?: boolean;
  onActivate?: () => void;
  /** Mover ESTE pane a otra posición. Ausente ⇒ no hay drag&drop. */
  onMove?: (from: PaneId, to: PaneId) => void;
  paneCount: number;
  /** `false` en variantes embebidas (no aplica hoy). */
  showWindowBar?: boolean;
}

/** Un pane autónomo de sprints. Chrome de ventana (identidad), barra de menú
 *  (filtros), y Gantt (contenido). Mismo patrón que `LogsTerminal`.
 *
 *  Colapsado (por zoom de otro) o minimizado (por elección propia) sigue
 *  montado — el `useState` interno del Gantt (expansiones, grupos colapsados)
 *  sobrevive al toggle porque `key={id}` no cambia. */
export function SprintPane({
  id, index, name, onRename,
  filters, onPatchFilters, onSelectSprint,
  minimized, onToggleMinimize, isZoomed, onToggleZoom, onClose,
  isCollapsed = false, isActive = false, onActivate,
  onMove, paneCount, showWindowBar = true,
}: SprintPaneProps) {
  const [dropTarget, setDropTarget] = useState(false);
  const effectiveName = name || defaultPaneName(index);
  const reducedToChrome = minimized || isCollapsed;

  const handleResetFilters = useCallback(() => {
    // "Limpiar filtros" preserva la vista (Activos/Finalizados): la vista es
    // la pestaña, no un filtro más. Mismo criterio que la SprintsPage vieja.
    onPatchFilters({
      status: EMPTY_SPRINTS_FILTERS.status,
      scopeType: EMPTY_SPRINTS_FILTERS.scopeType,
      scopeId: EMPTY_SPRINTS_FILTERS.scopeId,
      ownerTeamSlug: EMPTY_SPRINTS_FILTERS.ownerTeamSlug,
      mineOnly: EMPTY_SPRINTS_FILTERS.mineOnly,
    });
  }, [onPatchFilters]);

  return (
    <div
      onMouseDownCapture={onActivate}
      onDragOver={
        onMove
          ? (e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
            }
          : undefined
      }
      onDragEnter={onMove ? () => setDropTarget(true) : undefined}
      onDragLeave={
        onMove
          ? (e) => {
              if (!(e.currentTarget as HTMLElement).contains(
                e.relatedTarget as Node | null,
              )) {
                setDropTarget(false);
              }
            }
          : undefined
      }
      onDrop={
        onMove
          ? (e) => {
              e.preventDefault();
              setDropTarget(false);
              const from = e.dataTransfer.getData("text/plain");
              if (!from || from === id) return;
              onMove(from, id);
            }
          : undefined
      }
      // Borde siempre presente (transparente sin drop) para que el highlight no
      // mueva 1px el layout de los otros panes. El foco lo señala la window
      // bar con su fondo, así que el outer no marca active para no duplicar.
      className={`flex flex-col h-full min-h-0 min-w-0 rounded-md border ${
        dropTarget
          ? "border-primary border-dashed bg-primary-50/30"
          : "border-transparent"
      }`}
    >
      {showWindowBar && (
        <LogsTerminalWindowBar
          id={id}
          index={index}
          name={effectiveName}
          onRename={onRename}
          paneCount={paneCount}
          minimized={minimized}
          onToggleMinimize={onToggleMinimize}
          isZoomed={isZoomed}
          onToggleZoom={onToggleZoom}
          onClose={onClose}
          isActive={isActive}
          onActivate={onActivate}
          canDrag={!!onMove}
        />
      )}

      {!reducedToChrome && (
        <div className="flex-1 min-h-0 flex flex-col gap-2 pt-2 overflow-hidden">
          <div className="flex-shrink-0 px-2">
            <SprintsMenuBar
              filters={filters}
              onPatch={onPatchFilters}
              onResetFilters={handleResetFilters}
            />
          </div>
          <div className="flex-1 min-h-0 px-2 pb-2">
            <SprintsGantt
              filters={filters}
              onPatchFilters={onPatchFilters}
              onSelectSprint={onSelectSprint}
            />
          </div>
        </div>
      )}
    </div>
  );
}
