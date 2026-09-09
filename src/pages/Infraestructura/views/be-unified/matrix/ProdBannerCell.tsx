import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Rocket, ScrollText, Terminal, X } from "lucide-react";
import type {
  BeDeployRequest,
  BeProdStatusItem,
} from "../../../../../api/types";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";
import { formatDateTime } from "../../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../../Sandbox/utils/formatRelative";
import {
  BeDriftChip,
  computeBeDriftState,
} from "../../../components/BeDriftChip";
import { DEPLOY_STATUS_COLOR } from "../../../types/beStatusColors";

export interface ProdBannerCellProps {
  /** Version corriendo hoy en producción (último deploy `success`). */
  currentVersion: string | null;
  currentDeploy: BeDeployRequest | null;
  /** Deploy en vuelo (`requested` | `running`). Cuando existe, el banner
   *  responde "qué se está haciendo ahora" del lado prod. */
  activeDeploy: BeDeployRequest | null;
  /** SHA/ref corriendo en prod y en sbx — insumo del `BeDriftChip`. */
  prodSha: string | null;
  prodRef: string | null;
  sbxSha: string | null;
  sbxRef: string | null;
  /** Imágenes disponibles en el registry (filas con `state === "built"`).
   *  Vive acá y no en el banner de Sandbox porque el registry ES de
   *  Producción — es la sub-columna que este banner rotula. */
  builtCount: number;
  /** Status prod del slug para el botón "Operativa" (Fase 2 del refactor
   *  Ops→BE). Sólo se usa para el `aria-disabled` visual del botón — el item
   *  concreto viaja al modal por el callback `onOpenOpsMenu`. */
  prodStatusItem: BeProdStatusItem | null;
  onOpenLogs: () => void;
  /** `null` = todavía no hay `BeProdStatusItem` en cache; el botón queda
   *  disabled con hint. Cuando hay item, abre el menú del `BackendOpsModal`. */
  onOpenOpsMenu: (() => void) | null;
  /** Cierra el panel de detalle y vuelve al empty state. */
  onClose: () => void;
}

/** Celda 3 de la barra de banners — **qué version corre en Producción** y si
 *  difiere de la del Sandbox.
 *
 *  El `por <dev> · hace <X>` del deploy corriente se retiró (banner = sólo
 *  información básica): la fila de esa version ya dice `● Corriendo · desde
 *  hace X` en la col 3, y el autor está en el detalle de la fila expandida. El
 *  deploy **en vuelo** sí se queda: es el único lugar del panel que lo
 *  muestra.
 *
 *  El `[X]` de cerrar el panel vive acá (extremo derecho de la barra), donde
 *  el user espera el cierre de un panel de detalle. */
export function ProdBannerCell({
  currentVersion,
  currentDeploy,
  activeDeploy,
  prodSha,
  prodRef,
  sbxSha,
  sbxRef,
  builtCount,
  prodStatusItem,
  onOpenLogs,
  onOpenOpsMenu,
  onClose,
}: ProdBannerCellProps) {
  const driftState = computeBeDriftState({ sbxSha, prodSha, sbxRef, prodRef });

  return (
    <div className="min-w-0 h-full px-2 py-2 bg-success-50/30 flex flex-col gap-1 justify-center">
      {/* `flex-wrap`: es la columna más angosta (17%) y sin ancho mínimo de
          tabla los botones no entran en la misma línea que la version. Antes
          desbordaban — y con `overflow-x-hidden` el que se cortaba era el [X]
          de cerrar el panel. */}
      <div className="flex items-center gap-x-2 gap-y-1 flex-wrap min-w-0">
        <Rocket
          size={12}
          className="text-success flex-shrink-0"
          aria-hidden="true"
        />
        <span className="text-xs font-semibold text-success-700">
          Producción
        </span>
        <div className="ml-auto flex items-center gap-1 flex-shrink-0">
          <AppTooltip
            variant={prodStatusItem ? "action" : "dense"}
            title="Operativa"
            footer={prodStatusItem ? undefined : "Cargando estado prod…"}
            placement="bottom"
          >
            <span className="inline-flex">
              <Button
                isIconOnly
                size="sm"
                variant="flat"
                color="default"
                startContent={<Terminal size={14} />}
                isDisabled={!prodStatusItem || !onOpenOpsMenu}
                onPress={() => onOpenOpsMenu?.()}
              ></Button>
            </span>
          </AppTooltip>
          <AppTooltip
            variant="action"
            title="Logs de runtime de producción de este backend"
            placement="bottom"
          >
            {/* Icon-only: es la columna angosta (17%) y el label "Logs prod"
                se comía el ancho de la version. El tooltip ya lo nombra —
                mismo criterio que el botón de logs del lado FE. */}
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
            title="Cerrar el detalle de este backend"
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
      {/* `min-w-0` en la fila y `max-w-full` en el texto: sin eso, el
          `truncate` del span no puede encoger (whitespace-nowrap) y era lo
          único que seguía desbordando la columna angosta. */}
      <div className="flex items-center gap-1.5 flex-wrap min-w-0 text-[11px] text-default-500">
        {/* La version vive en la línea 2 y no al lado del título: es el dato
            más largo del banner (`YYYY-MM-DDtHHMM` en mono) y en la columna
            angosta no entraba junto a "Producción" + los dos botones. Acá
            tiene la línea entera y trunca si hace falta. */}
        {currentVersion ? (
          <code className="font-mono text-success-700 font-medium truncate max-w-full">
            {currentVersion}
          </code>
        ) : (
          <span className="text-default-400 italic truncate max-w-full">
            sin deploy registrado
          </span>
        )}
        <BeDriftChip
          state={driftState}
          sbxRef={sbxRef}
          prodRef={prodRef}
          sbxShort={sbxSha ? sbxSha.slice(0, 7) : null}
          prodShort={prodSha ? prodSha.slice(0, 7) : null}
        />
        {activeDeploy ? (
          <>
            <Chip
              size="sm"
              variant="flat"
              color={DEPLOY_STATUS_COLOR[activeDeploy.status]}
            >
              deploy {activeDeploy.status}
            </Chip>
            <AppTooltip
              variant="dense"
              title={`Deploy de ${activeDeploy.version}`}
              subtitle={`por ${activeDeploy.requested_by.name}`}
              footer={formatDateTime(activeDeploy.created_at)}
              placement="bottom"
            >
              <span className="cursor-help">
                {formatRelative(activeDeploy.created_at)}
              </span>
            </AppTooltip>
          </>
        ) : null}
      </div>
      {/* Sub-labels de las dos sub-columnas del `<td>` de Producción. Viven
          acá y NO en el header general (decisión del user: un renglón auxiliar
          en el header engrosaría también Sandbox, que no tiene sub-cols).
          `grid grid-cols-2` idéntico al del `<td>` → alineación pixel con las
          columnitas. Divider vertical entre los dos labels con la misma
          `border-default-300` que el `<td>` de las filas (única fuente,
          `MATRIX_COL_DIVIDER_CLASS`) — así se ve la MISMA línea corriendo del
          banner hasta el fondo del scroller. `border-t` arriba mínimo, para
          separar del bloque de version.

          Ya NO va `aria-hidden` en el contenedor: el badge de imágenes lleva
          dato, no decoración. Los dos labels sí quedan ocultos a AT (son el
          eco visual de las sub-columnas del `<td>`). */}
      <div className="grid grid-cols-2 pt-1 border-t border-success-200/60 text-[9px] uppercase tracking-wide text-default-500 font-medium [&>*:first-child]:pr-1 [&>*:first-child]:border-r [&>*:first-child]:border-default-300 [&>*:last-child]:pl-1">
        <div className="truncate flex items-center gap-1">
          <span aria-hidden="true">Registry</span>
          <RegistryCountBadge builtCount={builtCount} />
        </div>
        <div className="truncate" aria-hidden="true">
          VPS
        </div>
      </div>
    </div>
  );
}

/** Contador de imágenes del registry, pegado a su sub-label.
 *
 *  Badge hand-rolled y no `<Chip>`: el `size="sm"` de HeroUI mide 24px de alto
 *  contra los 9px del label y rompía el renglón de sub-labels, que es lo que
 *  alinea el banner con las sub-columnas del `<td>`.
 *
 *  `0` se muestra igual, en tono neutro: "no hay imágenes construidas" es
 *  información operativa (no se puede deployar nada), no un vacío que
 *  convenga esconder. */
function RegistryCountBadge({ builtCount }: { builtCount: number }) {
  const empty = builtCount === 0;
  return (
    <AppTooltip
      variant="dense"
      title={
        empty
          ? "Sin imágenes construidas en el registry"
          : `${builtCount} ${builtCount === 1 ? "imagen" : "imágenes"} en el registry`
      }
      placement="bottom"
    >
      <span
        className={
          "inline-flex items-center rounded-full px-1.5 py-px font-semibold tabular-nums cursor-help " +
          (empty
            ? "bg-default-200 text-default-600"
            : "bg-success-100 text-success-700")
        }
      >
        {builtCount}
      </span>
    </AppTooltip>
  );
}
