import { X } from "lucide-react";
import { AppTooltip } from "../../../../components/ChartTooltipCard";
import type { TerminalId } from "../../types/terminal";
import { LogsTerminalName } from "./LogsTerminalName";

export interface LogsTerminalWindowBarProps {
  /** ID — payload del drag del reorden. */
  id: TerminalId;
  /** Posición visible (1-based). Se usa en el tooltip del `[id]`. */
  index: number;
  /** Nombre efectivo (custom o default `Terminal N`). */
  name: string;
  onRename: (next: string) => void;
  /** Cantidad de terminales en el workspace. `> 1` habilita drag. */
  paneCount: number;
  /** Ausente ⇒ el botón X queda deshabilitado (único terminal). */
  onClose?: () => void;
  /** Foco visual: destaca la barra con el color primario. */
  isActive?: boolean;
  /** Click en la barra activa el terminal, con `mousedown` para ganarle al
   *  click de las filas del feed y a los botones. */
  onActivate?: () => void;
  /** Habilita el drag start desde la zona draggable de la barra. El drop lo
   *  maneja el container del terminal (ya es drop-target) para no duplicar el
   *  handler y arriesgar un doble-fire por bubbling. */
  canDrag?: boolean;
}

/** Chrome tipo ventana clásica, alto 24px. `[<id>] Nombre · drag zone · ×`.
 *
 *  **Es donde vive la identidad del terminal**: el ID estable `[<id>]` a la
 *  izquierda, el nombre editable, y el close a la derecha. El drag arranca
 *  desde la zona draggable de la barra (convención de escritorio).
 *
 *  Se sacaron los toggles de minimizar y maximizar: con el layout `tabs` un
 *  solo terminal está visible y esos gestos no significan nada, y en `grid`
 *  eran ruido más que ayuda (nadie los usaba, y el zoom generaba el bug de
 *  perder el otro terminal en el rail sin motivo claro). Cerrar sigue siendo
 *  la única acción de ventana. */
export function LogsTerminalWindowBar({
  id, index, name, onRename, paneCount, onClose,
  isActive = false, onActivate, canDrag: canDragProp,
}: LogsTerminalWindowBarProps) {
  const canDrag = (canDragProp ?? true) && paneCount > 1;

  const activeBg = isActive
    ? "bg-primary-50 border-primary"
    : "bg-default-100 border-divider";

  return (
    <div
      // `mousedown` en captura para ganar el foco antes de que el click en el
      // input o los botones tenga chance de sacárnoslo.
      onMouseDownCapture={onActivate}
      className={`flex-shrink-0 flex items-center gap-1.5 h-6 px-1.5 border-b ${activeBg}`}
    >
      <span
        title={
          canDrag
            ? `ID ${id} — posición ${index}. Arrastrá la barra para moverlo. El ID es estable al reordenar.`
            : `ID ${id} — posición ${index}. El ID es estable al reordenar.`
        }
        // El identificador `[a]` es el **ID estable** del terminal (no la
        // posición): sobrevive al reorden. La posición se lee del nombre
        // default (`Terminal N`), que sí renumera solo cuando el usuario
        // reordena o cierra otro. El [N] posicional se sacó de la filter bar
        // para que no haya dos etiquetas de identidad compitiendo.
        className="shrink-0 font-mono text-[11px] font-semibold text-default-500 select-none"
      >
        [{id}]
      </span>

      <LogsTerminalName
        name={name}
        onRename={onRename}
        isActive={isActive}
      />

      {/* Zona draggable — ocupa el hueco entre el nombre y los botones. El
          drag payload es el ID (no la posición), así el reorden no se rompe
          si la lista cambia mientras se arrastra. */}
      <div
        draggable={canDrag}
        onDragStart={
          canDrag
            ? (e) => {
                e.dataTransfer.setData("text/plain", id);
                e.dataTransfer.effectAllowed = "move";
              }
            : undefined
        }
        aria-hidden="true"
        className={`flex-1 h-full min-w-0 ${
          canDrag ? "cursor-grab active:cursor-grabbing" : ""
        }`}
      />

      <WindowButton
        label={onClose ? "Cerrar el terminal" : "Es el único terminal — no se puede cerrar"}
        onPress={onClose}
        variant="danger"
        isDisabled={!onClose}
      >
        <X size={12} />
      </WindowButton>
    </div>
  );
}

interface WindowButtonProps {
  label: string;
  onPress?: () => void;
  variant?: "default" | "danger";
  isDisabled?: boolean;
  children: React.ReactNode;
}

/** Botón 20×20 con el hover clásico de una barra de ventana. `danger` cambia
 *  el hover a rojo (patrón universal del close). No usa `<Button>` de HeroUI:
 *  su tamaño mínimo es 32px y no entra en un chrome de 24px. */
function WindowButton({
  label, onPress, variant = "default", isDisabled = false, children,
}: WindowButtonProps) {
  const hover =
    variant === "danger"
      ? "hover:bg-danger-100 hover:text-danger"
      : "hover:bg-default-200 hover:text-foreground";
  return (
    <AppTooltip variant="action" title={label}>
      <button
        type="button"
        aria-label={label}
        disabled={isDisabled}
        onClick={onPress}
        className={`shrink-0 inline-flex items-center justify-center h-5 w-5 rounded text-default-500 outline-none focus-visible:ring-2 focus-visible:ring-primary ${
          isDisabled ? "opacity-40 cursor-not-allowed" : hover
        }`}
      >
        {children}
      </button>
    </AppTooltip>
  );
}
