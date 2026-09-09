import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { ScrollText, Server } from "lucide-react";
import type { FeMountRequestRow } from "../../../../../api/types";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";
import { formatDateTime } from "../../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../../Sandbox/utils/formatRelative";

export interface SbxBannerCellProps {
  currentTag: string | null;
  currentRepo: string | null;
  /** Pedido de mount en vuelo (`pending`/`running`) para el FP. Presente
   *  cuando el worker está por swapear — el banner responde "qué se está
   *  haciendo ahora". */
  activeRequest: FeMountRequestRow | null;
  onOpenLogs: () => void;
}

/** Celda 2 de la barra de banners FE — qué corre AHORA en el contenedor de
 *  sandbox del FP + botón "Logs sandbox". Espeja al `SbxBannerCell` del BE
 *  en estructura, sólo cambia el eje: en el BE es un build en vuelo, acá es
 *  un mount request en vuelo. */
export function SbxBannerCell({
  currentTag,
  currentRepo,
  activeRequest,
  onOpenLogs,
}: SbxBannerCellProps) {
  return (
    <div className="min-w-0 h-full px-2 py-2 bg-secondary-50/30 flex flex-col gap-1 justify-center">
      <div className="flex items-center gap-2 min-w-0">
        <Server
          size={12}
          className="text-secondary flex-shrink-0"
          aria-hidden="true"
        />
        <span className="text-xs font-semibold text-secondary-700">
          Sandbox
        </span>
        {currentTag && (
          <AppTooltip
            variant="action"
            title={
              currentRepo
                ? `Corriendo ${currentRepo}:${currentTag} en el contenedor de sandbox`
                : `Tag ${currentTag} corriendo en el sandbox`
            }
            placement="bottom"
          >
            <Chip
              size="sm"
              color="secondary"
              variant="flat"
              className="font-mono cursor-help"
            >
              {currentTag}
            </Chip>
          </AppTooltip>
        )}
        <AppTooltip
          variant="action"
          title="Ver los access logs de nginx de este FP"
          placement="bottom"
        >
          <span className="ml-auto inline-flex flex-shrink-0">
            <Button
              size="sm"
              isIconOnly
              variant="flat"
              aria-label="Logs del sandbox"
              onPress={onOpenLogs}
            >
              <ScrollText size={14} />
            </Button>
          </span>
        </AppTooltip>
      </div>
      <div className="flex items-center gap-1.5 text-[11px] text-default-500">
        {activeRequest ? (
          <>
            <code className="text-[11px] text-default-600">
              #{activeRequest.id}
            </code>
            <MountTimer request={activeRequest} />
          </>
        ) : (
          <span className="text-default-400 italic">sin mounts en curso</span>
        )}
      </div>
    </div>
  );
}

function MountTimer({ request }: { request: FeMountRequestRow }) {
  const startedAt = request.picked_at ?? request.created_at;
  const queued = request.picked_at == null;
  return (
    <AppTooltip
      variant="dense"
      title={queued ? "Encolado" : "Tomado por el worker"}
      subtitle={formatDateTime(startedAt)}
      footer={`${request.repo}:${request.tag}`}
      placement="bottom"
    >
      <span className="cursor-help">
        {queued ? "en cola desde " : "montando desde "}
        {formatRelative(startedAt)}
      </span>
    </AppTooltip>
  );
}
