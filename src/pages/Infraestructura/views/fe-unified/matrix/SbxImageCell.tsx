import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { RotateCcw } from "lucide-react";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";
import type { FeImageRow } from "../../../types/feImageMatrix";

export interface SbxImageCellProps {
  row: FeImageRow;
  canMountSbx: boolean;
  onRequestMount: (input: { repo: string; tag: string }) => void;
}

/** Col 2 de la matriz FE: estado en sandbox + acción de mount. Igual que en
 *  el BE (`SbxCell`), la fila expandida usa `variant="detail"` — acá el FE
 *  no lo necesita porque toda la metadata de la fila cae en `ImageCell`
 *  (única col con contenido variable). Un solo look-and-feel.
 *
 *  El `RowStatusBadges` "sbx" colgante lo pone la fila host — acá sólo se
 *  muestra el chip visible interno. */
export function SbxImageCell({
  row,
  canMountSbx,
  onRequestMount,
}: SbxImageCellProps) {
  const { sbx, repo, tag } = row;
  const active = sbx.activeRequest;

  return (
    <div className="min-w-0 flex items-center justify-between gap-1.5">
      {sbx.isMounted ? (
        <Chip size="sm" color="secondary" variant="flat">
          montada
        </Chip>
      ) : active ? (
        <Chip size="sm" color="warning" variant="flat">
          {active.status === "running" ? "montando…" : "encolada"}
        </Chip>
      ) : (
        <span className="text-[11px] text-default-400 italic">disponible</span>
      )}
      <AppTooltip
        variant="dense"
        title={sbx.isMounted ? "Remontar esta versión" : "Volver a esta versión"}
        footer={
          canMountSbx
            ? "Monta la sandbox en esta imagen"
            : "Requiere capability read_full sobre este frontend_project"
        }
      >
        <span className="inline-flex flex-shrink-0">
          <Button
            size="sm"
            variant="light"
            color="secondary"
            isIconOnly
            aria-label={
              sbx.isMounted ? "Remontar esta versión" : "Volver a esta versión"
            }
            isDisabled={!canMountSbx}
            onPress={() => onRequestMount({ repo, tag })}
          >
            <RotateCcw size={14} />
          </Button>
        </span>
      </AppTooltip>
    </div>
  );
}
