import type { FeImageRow } from "../../../types/feImageMatrix";
import { RowStatusBadges } from "../../../components/RowStatusBadge";
import { FE_MATRIX_COL_DIVIDER_CLASS } from "./feMatrixCols";
import { ImageCell } from "./ImageCell";
import { ProdImageCell } from "./ProdImageCell";
import { SbxImageCell } from "./SbxImageCell";

export interface MatrixImageRowProps {
  row: FeImageRow;
  isNewest: boolean;
  isExpanded: boolean;
  canMountSbx: boolean;
  canPromoteProd: boolean;
  onToggleExpanded: () => void;
  onRequestMount: (input: { repo: string; tag: string }) => void;
  onRequestPromote: (input: { repo: string; tag: string }) => void;
}

/** Fila principal de la matriz FE: 3 celdas alineadas con el `<colgroup>`.
 *  Toda la fila es clickeable para toggle de la expansión (deep-link
 *  `?c=<repo>::<tag>`) — las acciones internas de las celdas cortan
 *  propagación con `stopPropagation`.
 *
 *  Tinting: prioridad Prod (success) > Sbx (secondary) > default. Cuando
 *  corre en los dos lados, gradient de secondary a success (misma matriz
 *  que el ex-`SbxFeDetailPanel`). El `isNewest` tinte warning se sacrifica
 *  a propósito acá — el chip "más nueva" dentro de `ImageCell` ya lo
 *  comunica, y warning peleaba con el chip live del sbx cuando la más nueva
 *  estaba montándose. */
export function MatrixImageRow({
  row,
  isNewest,
  isExpanded,
  canMountSbx,
  canPromoteProd,
  onToggleExpanded,
  onRequestMount,
  onRequestPromote,
}: MatrixImageRowProps) {
  const { sbx, prod } = row;
  const rowBg =
    sbx.isMounted && prod.isCurrent
      ? "bg-gradient-to-r from-secondary-50/60 to-success-50/60 hover:from-secondary-100/60 hover:to-success-100/60"
      : prod.isCurrent
        ? "bg-success-50/60 hover:bg-success-100/60"
        : sbx.isMounted
          ? "bg-secondary-50/60 hover:bg-secondary-100/60"
          : isExpanded
            ? "bg-default-50/60"
            : "hover:bg-default-50/40";

  return (
    <tr
      className={`relative border-t border-default-200 cursor-pointer ${rowBg}`}
      onClick={onToggleExpanded}
      aria-expanded={isExpanded}
    >
      <td
        className={`px-2 py-1.5 align-middle ${FE_MATRIX_COL_DIVIDER_CLASS}`}
      >
        <RowStatusBadges
          badges={[
            ...(prod.isCurrent
              ? ([{ icon: "prod", title: "Corre en Producción" }] as const)
              : []),
            ...(sbx.isMounted
              ? ([{ icon: "sbx", title: "Montada en Sandbox" }] as const)
              : []),
          ]}
        />
        <ImageCell row={row} isNewest={isNewest} />
      </td>
      <td
        className={`px-2 py-1.5 align-middle ${FE_MATRIX_COL_DIVIDER_CLASS}`}
        onClick={(e) => e.stopPropagation()}
      >
        <SbxImageCell
          row={row}
          canMountSbx={canMountSbx}
          onRequestMount={onRequestMount}
        />
      </td>
      <td
        className={`px-2 py-1.5 align-middle ${FE_MATRIX_COL_DIVIDER_CLASS}`}
        onClick={(e) => e.stopPropagation()}
      >
        <ProdImageCell
          row={row}
          canPromoteProd={canPromoteProd}
          onRequestPromote={onRequestPromote}
        />
      </td>
    </tr>
  );
}
