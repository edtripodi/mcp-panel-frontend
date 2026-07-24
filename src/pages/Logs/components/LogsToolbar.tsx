import { Button } from "@heroui/button";
import { Pause, Play, Radio } from "lucide-react";
import { AppTooltip } from "../../../components/ChartTooltipCard";

export interface LogsToolbarProps {
  /** Enganchar el bus de eventos (view-mode `live`). */
  live: boolean;
  /** Congelar el volcado del buffer sin cortar la conexión. */
  paused: boolean;
  onToggleLive: () => void;
  onTogglePause: () => void;
  /** Contenido extra a la derecha (botón de copiar, CTA del embed). */
  endContent?: React.ReactNode;
}

/** Los dos controles del terminal que **no** viven en el menú Preferencias:
 *  enganchar el tail en vivo y pausar.
 *
 *  Se quedan como botones porque son los que se tocan en el medio de una
 *  sesión —"pará que quiero leer esto"— y esconderlos detrás de dos clicks
 *  los volvería inútiles. Todo lo demás (seguir el final, envolver, columnas,
 *  recargar, vaciar, descargar, maximizar, cerrar) se mudó al menú, que es
 *  donde va lo que se elige una vez y se olvida.
 *
 *  Icon-only con `aria-label` + `AppTooltip variant="action"`. */
export function LogsToolbar({
  live, paused, onToggleLive, onTogglePause, endContent,
}: LogsToolbarProps) {
  return (
    <div className="flex items-center gap-1 shrink-0">
      <AppTooltip
        variant="action"
        title={live ? "Desenganchar el tail en vivo" : "Enganchar el tail en vivo"}
      >
        <Button
          isIconOnly
          size="sm"
          variant={live ? "flat" : "light"}
          color={live ? "success" : "default"}
          aria-label={
            live ? "Desenganchar el tail en vivo" : "Enganchar el tail en vivo"
          }
          aria-pressed={live}
          onPress={onToggleLive}
        >
          <Radio size={16} />
        </Button>
      </AppTooltip>

      <AppTooltip
        variant="action"
        // La pausa congela TODO el terminal, banda del vivo incluida; el
        // follow sólo suelta la de lectura. Sin decirlo, los dos controles se
        // leen como el mismo.
        title={
          paused
            ? "Reanudar: volcar de una vez todo lo que se acumuló"
            : "Congelar el terminal entero, incluida la banda del vivo (sin cortar la conexión)"
        }
      >
        <Button
          isIconOnly
          size="sm"
          variant={paused ? "flat" : "light"}
          color={paused ? "warning" : "default"}
          isDisabled={!live}
          aria-label={paused ? "Reanudar el feed" : "Pausar el feed"}
          aria-pressed={paused}
          onPress={onTogglePause}
        >
          {paused ? <Play size={16} /> : <Pause size={16} />}
        </Button>
      </AppTooltip>

      {endContent}
    </div>
  );
}
