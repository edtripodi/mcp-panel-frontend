import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Maximize2, Minimize2, X } from "lucide-react";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import type { SourceSelection } from "../types/filters";
import { describeLogKey } from "../utils/sourceSelection";
import { sourceColor } from "../utils/sourceColor";

export interface LogsPaneHeaderProps {
  /** Número visible del terminal. */
  index: number;
  /** Qué mira este terminal. Vacía = todo el entorno. */
  selection: SourceSelection;
  /** Acciones del terminal (la toolbar de iconos). */
  actions?: React.ReactNode;
  /** El que editan el árbol y los filtros de la página. */
  isFocused?: boolean;
  isZoomed?: boolean;
  onToggleZoom?: () => void;
  /** Ausente ⇒ es el único terminal y no se puede cerrar. */
  onClose?: () => void;
}

/** Cuántas fuentes se nombran antes de resumir. Cuatro chips de ~90px ya se
 *  comen la mitad del ancho de un terminal en grilla. */
const MAX_CHIPS = 3;

/** Encabezado de UN terminal: su número, qué mira y qué se le puede hacer.
 *
 *  Absorbe la fila que antes era sólo de la toolbar: los contadores y el
 *  estado bajaron a la status line, así que acá entran las fuentes — que es
 *  lo que uno necesita saber de un vistazo cuando hay cuatro terminales
 *  abiertos y todos se parecen. */
export function LogsPaneHeader({
  index, selection, actions, isFocused = false, isZoomed = false,
  onToggleZoom, onClose,
}: LogsPaneHeaderProps) {
  const labels = selection
    .map(describeLogKey)
    .filter((l): l is string => l !== null);
  const shown = labels.slice(0, MAX_CHIPS);
  const rest = labels.length - shown.length;

  return (
    // `overflow-hidden`: en una celda angosta de la grilla las acciones no
    // encogen, y sin esto se derramarían sobre el terminal de al lado.
    <div className="flex-shrink-0 flex items-center gap-1.5 min-w-0 overflow-hidden">
      <span
        aria-label={`Terminal ${index}${isFocused ? " (enfocado)" : ""}`}
        className={`shrink-0 font-mono text-[11px] font-semibold tabular-nums ${
          isFocused ? "text-primary" : "text-default-500"
        }`}
      >
        [{index}]
      </span>

      <div className="flex items-center gap-1 min-w-0 overflow-hidden">
        {labels.length === 0 ? (
          <span className="font-mono text-[11px] text-default-500 truncate">
            todo el entorno
          </span>
        ) : (
          shown.map((label) => (
            <span
              key={label}
              className={`font-mono text-[11px] truncate ${sourceColor(label)}`}
            >
              {label}
            </span>
          ))
        )}
        {rest > 0 && (
          <AppTooltip
            variant="dense"
            title={`${labels.length} fuentes seleccionadas`}
            subtitle={labels.join(" · ")}
          >
            <span tabIndex={0} className="shrink-0 rounded outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <Chip size="sm" variant="flat" color="default">
                +{rest}
              </Chip>
            </span>
          </AppTooltip>
        )}
      </div>

      <div className="ml-auto shrink-0 flex items-center gap-1">
        {actions}
        {onToggleZoom && (
          <AppTooltip
            variant="action"
            title={
              isZoomed
                ? "Devolver el alto a los demás terminales"
                : "Maximizar este terminal (los otros quedan en un rail)"
            }
          >
            <Button
              isIconOnly
              size="sm"
              variant={isZoomed ? "flat" : "light"}
              color={isZoomed ? "primary" : "default"}
              aria-label={
                isZoomed ? "Restaurar el terminal" : "Maximizar el terminal"
              }
              aria-pressed={isZoomed}
              onPress={onToggleZoom}
            >
              {isZoomed ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </Button>
          </AppTooltip>
        )}
        {onClose && (
          <AppTooltip variant="action" title="Cerrar este terminal">
            <Button
              isIconOnly
              size="sm"
              variant="light"
              aria-label={`Cerrar el terminal ${index}`}
              onPress={onClose}
            >
              <X size={16} />
            </Button>
          </AppTooltip>
        )}
      </div>
    </div>
  );
}
