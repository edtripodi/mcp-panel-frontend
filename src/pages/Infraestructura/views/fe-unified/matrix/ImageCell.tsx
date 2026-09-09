import { Chip } from "@heroui/chip";
import { Info } from "lucide-react";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";
import type { FeImageRow } from "../../../types/feImageMatrix";
import { formatDateTime } from "../../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../../Sandbox/utils/formatRelative";
import { FE_IMAGE_SUBCOLS_TEMPLATE } from "./feMatrixCols";

export interface ImageCellProps {
  row: FeImageRow;
  /** Marca la imagen más nueva del registry cuando aún no está en prod —
   *  igual criterio que el ex-`SbxFeDetailPanel` (chip "más nueva"). */
  isNewest: boolean;
}

/** Col 1 de la matriz FE — subdividida en 4 sub-columnas (Tag / Pusheado
 *  por / Cuándo / Digest) para preservar el formato tabular del ex
 *  `SbxFeDetailPanel` (pedido del user 2026-08-28). El `grid` acá comparte
 *  `FE_IMAGE_SUBCOLS_TEMPLATE` con el sub-header del `FeImageMatrix` — así
 *  las 4 sub-cols quedan alineadas al pixel entre fila y encabezado. */
export function ImageCell({ row, isNewest }: ImageCellProps) {
  const { image, sbx, prod } = row;
  const tagColor = prod.isCurrent
    ? "text-success-700 font-semibold"
    : sbx.isMounted
      ? "text-secondary-700 font-semibold"
      : "text-default-700";
  const digestColor = prod.isCurrent
    ? "text-success-700 font-semibold"
    : sbx.isMounted
      ? "text-secondary-700 font-semibold"
      : "text-default-500";

  return (
    <div
      className="grid items-center gap-2 min-w-0"
      style={{ gridTemplateColumns: FE_IMAGE_SUBCOLS_TEMPLATE }}
    >
      <div className="flex items-center gap-1.5 flex-wrap min-w-0">
        <code className={`font-mono ${tagColor}`}>{image.tag}</code>
        {!image.tracked && (
          <AppTooltip
            variant="action"
            title="Imagen pre-atribución (sin datos de pusher)"
          >
            <Info
              size={12}
              className="text-default-400 cursor-help"
              aria-label="pre-atribución"
            />
          </AppTooltip>
        )}
        {isNewest && !prod.isCurrent && (
          <AppTooltip
            variant="action"
            title="Imagen más reciente del registry — todavía no está en Producción"
          >
            <Chip
              size="sm"
              color="warning"
              variant="flat"
              className="cursor-help"
            >
              más nueva
            </Chip>
          </AppTooltip>
        )}
      </div>
      <div className="min-w-0 truncate text-default-700">
        {image.pushed_by
          ? image.pushed_by.username
            ? `@${image.pushed_by.username}`
            : image.pushed_by.name
          : "—"}
      </div>
      <div className="min-w-0 truncate">
        <TimestampWithTooltip iso={image.pushed_at} />
      </div>
      <code className={`text-[11px] truncate ${digestColor}`}>
        {image.digest ? image.digest.slice(7, 19) : "—"}
      </code>
    </div>
  );
}

function TimestampWithTooltip({ iso }: { iso: string | null }) {
  if (!iso) return <span className="text-default-400">—</span>;
  return (
    <AppTooltip variant="action" title={formatDateTime(iso)} placement="top">
      <span className="text-default-700 cursor-help">{formatRelative(iso)}</span>
    </AppTooltip>
  );
}
