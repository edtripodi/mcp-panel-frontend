import { Plus, X } from "lucide-react";
import { useState } from "react";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import type { TerminalId, TerminalIdentity } from "../types/terminal";
import { defaultTerminalName } from "../utils/terminalIdentity";
import { LogsTerminalName } from "./LogsTerminal/LogsTerminalName";

export interface LogsTabBarProps {
  panes: readonly TerminalIdentity[];
  activeId: TerminalId;
  onActivate: (id: TerminalId) => void;
  onClose: (id: TerminalId) => void;
  onRename: (id: TerminalId, next: string) => void;
  onMove?: (from: TerminalId, to: TerminalId) => void;
  onAdd?: () => void;
}

/** Tab bar tipo emulador de terminal (gnome-terminal / iTerm2). Reemplaza la
 *  vista apilada para el layout `tabs`: un solo terminal visible a la vez y
 *  esta barra arriba para saltar entre ellos.
 *
 *  Cada tab lleva `[id] Nombre × `. Drag para reordenar entre tabs (payload =
 *  ID del arrastrado, drop-target = tab del destino). Doble-click en el
 *  nombre entra en edit — reusa `LogsTerminalName`. El botón `+` al final
 *  llama `onAdd` (mismo callback que el "+ Terminal" del header). */
export function LogsTabBar({
  panes, activeId, onActivate, onClose, onRename, onMove, onAdd,
}: LogsTabBarProps) {
  const canDrag = panes.length > 1 && !!onMove;

  return (
    <div
      role="tablist"
      aria-label="Terminales abiertos"
      className="flex-shrink-0 flex items-stretch gap-0.5 border-b border-divider bg-default-50 pl-1 pt-1 overflow-x-auto"
    >
      {panes.map((pane, index) => (
        <Tab
          key={pane.id}
          pane={pane}
          index={index}
          isActive={pane.id === activeId}
          canClose={panes.length > 1}
          onActivate={() => onActivate(pane.id)}
          onClose={() => onClose(pane.id)}
          onRename={(next) => onRename(pane.id, next)}
          onMove={onMove}
          canDrag={canDrag}
        />
      ))}

      {onAdd && (
        <AppTooltip variant="action" title="Abrir otro terminal">
          <span className="inline-flex self-end">
            <button
              type="button"
              aria-label="Abrir otro terminal"
              onClick={onAdd}
              className="mb-[-1px] h-7 w-7 flex items-center justify-center rounded-t-md text-default-500 hover:text-foreground hover:bg-default-100 outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Plus size={14} />
            </button>
          </span>
        </AppTooltip>
      )}
    </div>
  );
}

interface TabProps {
  pane: TerminalIdentity;
  index: number;
  isActive: boolean;
  canClose: boolean;
  onActivate: () => void;
  onClose: () => void;
  onRename: (next: string) => void;
  onMove?: (from: TerminalId, to: TerminalId) => void;
  canDrag: boolean;
}

function Tab({
  pane, index, isActive, canClose,
  onActivate, onClose, onRename, onMove, canDrag,
}: TabProps) {
  const [dropTarget, setDropTarget] = useState(false);
  const effectiveName = pane.name || defaultTerminalName(index + 1);

  return (
    <div
      role="tab"
      aria-selected={isActive}
      // `mousedown` en captura para ganar el foco antes que el edit del nombre
      // le arrastre el foco al input.
      onMouseDownCapture={onActivate}
      draggable={canDrag}
      onDragStart={
        canDrag
          ? (e) => {
              e.dataTransfer.setData("text/plain", pane.id);
              e.dataTransfer.effectAllowed = "move";
            }
          : undefined
      }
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
              if (!from || from === pane.id) return;
              onMove(from, pane.id);
            }
          : undefined
      }
      // El tab activo sobresale del border-bottom del contenedor: se pinta con
      // `mb-[-1px]` + `border-b-transparent` para tapar la línea. Los inactivos
      // quedan medio hundidos con `border-b-divider`. Es el idioma clásico de
      // los emuladores.
      className={`group flex-shrink-0 mb-[-1px] flex items-center gap-1.5 pl-2 pr-1 h-7 rounded-t-md border border-b-0 max-w-[220px] min-w-[80px] outline-none focus-visible:ring-2 focus-visible:ring-primary ${
        isActive
          ? "bg-content1 border-divider text-foreground"
          : "bg-default-100 border-transparent text-default-600 hover:text-foreground hover:bg-default-200"
      } ${
        dropTarget && !isActive
          ? "outline outline-2 outline-primary outline-offset-[-2px]"
          : ""
      } ${canDrag ? "cursor-grab active:cursor-grabbing" : ""}`}
    >
      <span
        className="shrink-0 font-mono text-[10px] text-default-500 select-none"
        title={`ID ${pane.id} — posición ${index + 1}`}
      >
        [{pane.id}]
      </span>

      <LogsTerminalName
        name={effectiveName}
        onRename={onRename}
        isActive={isActive}
      />

      <AppTooltip
        variant="action"
        title={canClose ? "Cerrar el terminal" : "Es el único terminal — no se puede cerrar"}
      >
        <button
          type="button"
          aria-label={canClose ? `Cerrar ${effectiveName}` : "Único terminal"}
          disabled={!canClose}
          onClick={(e) => {
            // Sin stopPropagation el click en × también activaría el tab.
            e.stopPropagation();
            if (canClose) onClose();
          }}
          className={`shrink-0 h-4 w-4 flex items-center justify-center rounded outline-none focus-visible:ring-2 focus-visible:ring-primary transition ${
            canClose
              ? "text-default-400 hover:bg-danger-100 hover:text-danger opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
              : "opacity-30 cursor-not-allowed"
          }`}
        >
          <X size={11} />
        </button>
      </AppTooltip>
    </div>
  );
}
