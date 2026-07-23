import { Button } from "@heroui/button";
import {
  ArrowDownToLine, Download, Eraser, Pause, Play, Radio, RefreshCw, WrapText,
} from "lucide-react";
import { AppTooltip } from "../../../components/ChartTooltipCard";

export interface LogsToolbarProps {
  wrap: boolean;
  follow: boolean;
  /** Enganchar el bus de eventos (view-mode `live`). */
  live: boolean;
  /** Congelar el volcado del buffer sin cortar la conexión. */
  paused: boolean;
  isFetching: boolean;
  onToggleWrap: () => void;
  onToggleFollow: () => void;
  onToggleLive: () => void;
  onTogglePause: () => void;
  /** Vacía lo que está en pantalla sin tocar la conexión ni los filtros. */
  onClear: () => void;
  /** Baja el buffer visible como `.log`. Deshabilitado si no hay nada. */
  onDownload: () => void;
  canDownload: boolean;
  /** Vuelve a anclar la ventana del histórico al ahora y refetchea. */
  onReload: () => void;
  /** Contenido extra a la izquierda (chip de conexión, contadores). */
  startContent?: React.ReactNode;
  /** Contenido extra a la derecha (menú de columnas, CTA del embed). */
  endContent?: React.ReactNode;
}

/** Barra de acciones de la consola. Todo icon-only lleva `aria-label` +
 *  `AppTooltip variant="action"`. */
export function LogsToolbar({
  wrap, follow, live, paused, isFetching, canDownload,
  onToggleWrap, onToggleFollow, onToggleLive, onTogglePause, onReload,
  onClear, onDownload, startContent, endContent,
}: LogsToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 min-w-0">
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {startContent}
      </div>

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
          // follow sólo suelta la de lectura. Sin decirlo, los dos botones
          // se leen como el mismo.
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

        <AppTooltip
          variant="action"
          title={
            follow
              ? "Soltar el feed: congela lo que estás leyendo y el vivo sigue corriendo en una banda aparte (también se suelta al scrollear hacia arriba)"
              : "Volver al final y reenganchar: las dos bandas vuelven a ser una (también se engancha al llegar al fondo)"
          }
        >
          <Button
            isIconOnly
            size="sm"
            variant={follow ? "flat" : "light"}
            color={follow ? "primary" : "default"}
            aria-label={
              follow ? "Dejar de seguir el final" : "Seguir el final del feed"
            }
            aria-pressed={follow}
            onPress={onToggleFollow}
          >
            <ArrowDownToLine size={16} />
          </Button>
        </AppTooltip>

        <AppTooltip
          variant="action"
          title={wrap ? "Cortar los mensajes largos" : "Envolver los mensajes largos"}
        >
          <Button
            isIconOnly
            size="sm"
            variant={wrap ? "flat" : "light"}
            color={wrap ? "primary" : "default"}
            aria-label={
              wrap ? "Cortar los mensajes largos" : "Envolver los mensajes largos"
            }
            aria-pressed={wrap}
            onPress={onToggleWrap}
          >
            <WrapText size={16} />
          </Button>
        </AppTooltip>

        <AppTooltip
          variant="action"
          title="Vaciar lo que está en pantalla (no toca filtros ni conexión)"
        >
          <Button
            isIconOnly
            size="sm"
            variant="light"
            aria-label="Vaciar la consola"
            onPress={onClear}
          >
            <Eraser size={16} />
          </Button>
        </AppTooltip>

        <AppTooltip
          variant="action"
          title="Descargar como .log lo que está en pantalla"
        >
          <Button
            isIconOnly
            size="sm"
            variant="light"
            aria-label="Descargar los logs visibles"
            isDisabled={!canDownload}
            onPress={onDownload}
          >
            <Download size={16} />
          </Button>
        </AppTooltip>

        <AppTooltip
          variant="action"
          title="Recargar el histórico hasta el momento actual"
        >
          <Button
            isIconOnly
            size="sm"
            variant="light"
            aria-label="Recargar el histórico"
            isLoading={isFetching}
            onPress={onReload}
          >
            <RefreshCw size={16} />
          </Button>
        </AppTooltip>

        {endContent}
      </div>
    </div>
  );
}
