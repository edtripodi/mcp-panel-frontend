import { Button } from "@heroui/button";
import { ArrowDownToLine, RefreshCw, WrapText } from "lucide-react";
import { AppTooltip } from "../../../components/ChartTooltipCard";

export interface LogsToolbarProps {
  wrap: boolean;
  follow: boolean;
  isFetching: boolean;
  onToggleWrap: () => void;
  onToggleFollow: () => void;
  /** Vuelve a anclar la ventana del histórico al ahora y refetchea. */
  onReload: () => void;
  /** Contenido extra a la izquierda (chip de conexión, contadores). */
  startContent?: React.ReactNode;
  /** Contenido extra a la derecha (CTA del embed). */
  endContent?: React.ReactNode;
}

/** Barra de acciones de la consola. Todo icon-only lleva `aria-label` +
 *  `AppTooltip variant="action"`. */
export function LogsToolbar({
  wrap, follow, isFetching, onToggleWrap, onToggleFollow, onReload,
  startContent, endContent,
}: LogsToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 min-w-0">
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {startContent}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <AppTooltip
          variant="action"
          title={follow ? "Dejar de seguir el final" : "Seguir el final del feed"}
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
