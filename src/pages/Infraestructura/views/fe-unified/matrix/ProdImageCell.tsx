import { Button } from "@heroui/button";
import { Rocket } from "lucide-react";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";
import { ConfirmationChip } from "../../../../Deployments/components/ProdFpTable";
import type { FeImageRow } from "../../../types/feImageMatrix";

export interface ProdImageCellProps {
  row: FeImageRow;
  canPromoteProd: boolean;
  onRequestPromote: (input: { repo: string; tag: string }) => void;
}

/** Col 3 de la matriz FE: estado en producción + acción de promover. Si es
 *  el tag actual, en vez del botón muestra "—" (no tiene sentido re-promover
 *  lo mismo). `ConfirmationChip` cuelga de la última promoción registrada
 *  del tag — señaliza si el webhook confirmó el swap remoto. */
export function ProdImageCell({
  row,
  canPromoteProd,
  onRequestPromote,
}: ProdImageCellProps) {
  const { prod, repo, tag } = row;

  return (
    <div className="min-w-0 flex items-center justify-between gap-1.5">
      {prod.lastPromotion ? (
        <ConfirmationChip lastEventId={prod.lastPromotion.last_event_id} />
      ) : (
        <span className="text-[11px] text-default-400 italic">
          sin promoción
        </span>
      )}
      {prod.isCurrent ? (
        <AppTooltip
          variant="action"
          title="Este tag ya corre en Producción"
        >
          <span className="text-default-400 text-xs cursor-help">—</span>
        </AppTooltip>
      ) : (
        <AppTooltip
          variant="dense"
          title="Deployar a Producción"
          footer={
            canPromoteProd
              ? "Promueve esta versión al entorno productivo"
              : "Requiere capability promote_prod sobre este frontend_project"
          }
        >
          <span className="inline-flex flex-shrink-0">
            <Button
              size="sm"
              variant="light"
              color="success"
              isIconOnly
              aria-label="Deployar a Producción"
              isDisabled={!canPromoteProd}
              onPress={() => onRequestPromote({ repo, tag })}
            >
              <Rocket size={14} />
            </Button>
          </span>
        </AppTooltip>
      )}
    </div>
  );
}
