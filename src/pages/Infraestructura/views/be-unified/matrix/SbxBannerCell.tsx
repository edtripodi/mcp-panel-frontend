import { Button } from "@heroui/button";
import { ScrollText, Server } from "lucide-react";
import type { BuildRequest } from "../../../../../api/types";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";
import { formatDateTime } from "../../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../../Sandbox/utils/formatRelative";

export interface SbxBannerCellProps {
  /** Build en vuelo (`pending` | `running`) más reciente. Cuando existe, el
   *  banner responde "qué se está haciendo ahora". */
  activeBuild: BuildRequest | null;
  onOpenLogs: () => void;
}

/** Celda 2 de la barra de banners — **qué se está construyendo ahora**.
 *
 *  Adelgazada a pedido del user: la segunda línea decía `corre <ref> <sha>`,
 *  que es exactamente lo que ya dicen, con más contexto, el header de la rama
 *  aplicada (nombre + chip `Corriendo en Sandbox` + HEAD) y el tint de la
 *  celda de esa fila. Era la tercera copia del mismo hecho — y en los
 *  worktrees detached se veía dos veces seguidas el mismo short SHA, porque el
 *  `ref` **es** el SHA.
 *
 *  El cronómetro del build sale de `picked_at` (cuándo lo tomó el worker) con
 *  fallback a `created_at` (todavía en cola). No hay `setInterval`: el
 *  orquestador pone `refetchInterval` en `listServiceBuilds` mientras hay un
 *  build en vuelo, y cada refetch re-renderiza el relativo. */
export function SbxBannerCell({
  activeBuild,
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

        <AppTooltip
          variant="action"
          title="Logs de runtime del sandbox de este backend"
          placement="bottom"
        >
          {/* Icon-only, igual que el de Producción (pedido del user): dos
              botones con la misma función y distinto peso visual se leían como
              acciones distintas. El tooltip ya los nombra. */}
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
      {/* Línea 2 = build en vuelo a nivel backend (id + cronómetro), sin el
          chip `Construyendo`: ese chip vive ahora en la col Registry de la
          fila del commit que se está construyendo (pedido del user — así se
          entiende cuál imagen es la que está en vuelo). Acá queda sólo el
          contexto backend-wide "hay algo corriendo desde X". El contador de
          imágenes se fue al badge del sub-label `Registry` del banner de
          Producción (pedido previo del user). */}
      <div className="flex items-center justify-between gap-1.5 flex-wrap text-[11px] text-default-500">
        {activeBuild ? (
          <>
            <code className="text-[11px] text-default-600">
              #{activeBuild.id}
            </code>
            <BuildTimer build={activeBuild} />
          </>
        ) : (
          <span className="text-default-400 italic">sin builds en curso</span>
        )}
      </div>
    </div>
  );
}

function BuildTimer({ build }: { build: BuildRequest }) {
  const startedAt = build.picked_at ?? build.created_at;
  const queued = build.picked_at == null;
  return (
    <AppTooltip
      variant="dense"
      title={queued ? "Encolado" : "Tomado por el worker"}
      subtitle={formatDateTime(startedAt)}
      footer={`git_ref: ${build.git_ref}`}
      placement="bottom"
    >
      <span className="cursor-help">
        {queued ? "en cola desde " : "corriendo desde "}
        {formatRelative(startedAt)}
      </span>
    </AppTooltip>
  );
}
