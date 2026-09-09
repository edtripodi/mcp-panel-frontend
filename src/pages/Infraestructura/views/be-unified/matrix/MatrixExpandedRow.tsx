import { Container, GitCommit, Rocket } from "lucide-react";
import type { PlanKind } from "../../../../../api/types";
import { CommitAttributionBlock } from "../../../../Sandbox/components/CommitAttributionAccordion";
import type {
  MatrixCommitTarget,
  MatrixRow,
} from "../../../types/beCommitMatrix";
import {
  MATRIX_COLS,
  MATRIX_COL_DIVIDER_CLASS,
  MATRIX_GRID_TEMPLATE,
} from "./matrixCols";
import { ProdCell } from "./ProdCell";
import { SbxCell } from "./SbxCell";

export interface MatrixExpandedRowProps {
  row: MatrixRow;
  serviceSlug: string;
  /** Worktree del que leer el detalle del commit. El endpoint de attribution
   *  lo necesita para resolver el SHA. */
  worktreeLabel: string | null;
  onOpenPlan?: (planId: number, kind: PlanKind) => void;
}

/** Detalle de la fila expandida — una sola celda `colSpan=3` con tres bloques
 *  que espejan las columnas de arriba (commit / imagen / deploy).
 *
 *  Las columnas 2 y 3 **reusan** `SbxCell` / `ProdCell` con
 *  `variant="detail"`: la celda decide cómo mostrarse en cada contexto, en
 *  vez de tener dos componentes que van a divergir (OCP). */
export function MatrixExpandedRow({
  row,
  serviceSlug,
  worktreeLabel,
  onOpenPlan,
}: MatrixExpandedRowProps) {
  return (
    <tr className="border-t border-default-200 bg-default-50/60">
      {/* Sin padding horizontal en el `<td>`: los % del grid se calculan
          sobre el ancho completo de la tabla, igual que el `<colgroup>`. El
          padding lo lleva cada bloque. */}
      <td colSpan={MATRIX_COLS.length} className="py-3">
        {/* Mismo template que el `<colgroup>`: los 3 bloques del detalle caen
            debajo de la columna que espejan. Con tercios iguales el bloque
            "imagen" arrancaba corrido respecto de la col 2 y se perdía la
            lectura vertical. */}
        <div
          className="grid grid-cols-1 xl:grid-cols-[var(--matrix-cols)]"
          style={{ ["--matrix-cols" as string]: MATRIX_GRID_TEMPLATE }}
        >
          <section
            aria-label="Detalle del commit"
            className={`min-w-0 space-y-1.5 px-3 ${MATRIX_COL_DIVIDER_CLASS}`}
          >
            <BlockHeading icon={<GitCommit size={11} />}>commit</BlockHeading>
            {row.commit ? (
              <CommitAttributionBlock
                serviceSlug={serviceSlug}
                sha={row.commit.sha}
                worktree={worktreeLabel ?? undefined}
                onOpenPlan={onOpenPlan}
              />
            ) : (
              <p className="text-[11px] text-default-500 italic">
                {row.sha
                  ? "El commit no está en el log del worktree — sin detalle de attribution disponible."
                  : "Esta fila no tiene commit asociado (deploy sin imagen en el registry)."}
              </p>
            )}
          </section>

          <section
            aria-label="Detalle de la imagen"
            className={`min-w-0 space-y-1.5 px-3 ${MATRIX_COL_DIVIDER_CLASS}`}
          >
            <BlockHeading icon={<Container size={11} />}>imagen</BlockHeading>
            <SbxCell row={row} variant="detail" />
          </section>

          <section
            aria-label="Detalle del deploy"
            className={`min-w-0 space-y-1.5 px-3 ${MATRIX_COL_DIVIDER_CLASS}`}
          >
            <BlockHeading icon={<Rocket size={11} />}>deploy</BlockHeading>
            <ProdCell serviceSlug={serviceSlug} row={row} variant="detail" />
          </section>
        </div>
      </td>
    </tr>
  );
}

function BlockHeading({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <h4 className="flex items-center gap-1 text-[10px] font-semibold text-default-500 uppercase tracking-wide">
      {icon}
      {children}
    </h4>
  );
}
