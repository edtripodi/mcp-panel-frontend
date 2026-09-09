import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Container as ContainerIcon, Rocket, ScrollText, X } from "lucide-react";
import type { ProdRemote } from "../../../../../api/types";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";
import { StatusChip } from "../../../../Deployments/components/ProdFpTable";

export interface ProdBannerCellProps {
  remote: ProdRemote | null;
  onOpenLogs: () => void;
  onOpenRemoteSnapshot: () => void;
  onClose: () => void;
}

/** Celda 3 de la barra de banners FE — qué corre en Producción hoy. Espeja
 *  al `ProdBannerCell` del BE pero SIN el botón "Operativa" (no aplica a
 *  FE: no hay migrate/restart/exec).
 *
 *  Tres botones: "Logs prod", "Container remoto" (abre drawer `remote-snapshot`
 *  con el snapshot completo) y "Cerrar detalle" — igual que el BE. */
export function ProdBannerCell({
  remote,
  onOpenLogs,
  onOpenRemoteSnapshot,
  onClose,
}: ProdBannerCellProps) {
  return (
    <div className="min-w-0 h-full px-2 py-2 bg-success-50/30 flex flex-col gap-1 justify-center">
      <div className="flex items-center gap-x-2 gap-y-1 flex-wrap min-w-0">
        <Rocket
          size={12}
          className="text-success flex-shrink-0"
          aria-hidden="true"
        />
        <span className="text-xs font-semibold text-success-700">
          Producción
        </span>
        <StatusChip remote={remote} />
        <div className="ml-auto flex items-center gap-1 flex-shrink-0">
          <AppTooltip
            variant="action"
            title="Snapshot completo del container remoto"
            placement="bottom"
          >
            <span className="inline-flex">
              <Button
                size="sm"
                isIconOnly
                variant="flat"
                aria-label="Container remoto"
                isDisabled={!remote}
                onPress={onOpenRemoteSnapshot}
              >
                <ContainerIcon size={14} />
              </Button>
            </span>
          </AppTooltip>
          <AppTooltip
            variant="action"
            title="Logs de runtime de producción de este FP"
            placement="bottom"
          >
            <span className="inline-flex">
              <Button
                size="sm"
                isIconOnly
                variant="flat"
                aria-label="Logs de producción"
                onPress={onOpenLogs}
              >
                <ScrollText size={14} />
              </Button>
            </span>
          </AppTooltip>
          <AppTooltip
            variant="action"
            title="Cerrar el detalle de este FP"
            placement="bottom"
          >
            <span className="inline-flex">
              <Button
                size="sm"
                isIconOnly
                variant="light"
                aria-label="Cerrar el detalle"
                onPress={onClose}
              >
                <X size={14} />
              </Button>
            </span>
          </AppTooltip>
        </div>
      </div>
      <div className="flex items-center gap-1.5 flex-wrap min-w-0 text-[11px] text-default-500">
        {remote ? (
          <>
            <Chip
              size="sm"
              color="success"
              variant="flat"
              className="font-mono"
            >
              {remote.current_tag}
            </Chip>
            <span className="text-default-400 truncate">
              {remote.container_name}
            </span>
            {remote.health && (
              <>
                <span className="text-default-400">·</span>
                <span className="text-default-500">{remote.health}</span>
              </>
            )}
          </>
        ) : (
          <span className="text-default-400 italic">
            sin container remoto (nunca deployado)
          </span>
        )}
      </div>
    </div>
  );
}
