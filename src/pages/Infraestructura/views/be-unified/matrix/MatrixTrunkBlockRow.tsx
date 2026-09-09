import { GitBranch } from "lucide-react";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";
import { MATRIX_COL_DIVIDER_CLASS } from "./matrixCols";

export interface MatrixTrunkBlockRowProps {
  /** Rama del worktree — la que estás mirando. */
  branch: string;
  count: number;
}

/** Encabezado del tramo de **tronco**: los commits que están directamente en la
 *  rama del worktree, sin haber entrado por un merge.
 *
 *  **Por qué existe.** Antes estos commits iban sueltos, sin etiqueta, con los
 *  bloques de rama intercalados en el medio — y la pregunta que se llevó el
 *  user fue literal: "¿pertenecen al main o a qué rama esos commits?". El
 *  worktree nombraba su rama arriba de todo, pero a 15 filas de distancia y sin
 *  decir que estas filas eran las suyas.
 *
 *  **No es un accordion**, a diferencia de `MatrixBranchBlockRow`: es la línea
 *  principal del worktree y esconderla no le sirve a nadie. Por eso tampoco
 *  lleva chevron ni riel — el riel `primary` es lo que marca "esto cuelga del
 *  tronco", y el tronco no cuelga de nada. Tono `default` por lo mismo: las
 *  ramas son `primary`, el tronco es la superficie. */
export function MatrixTrunkBlockRow({
  branch,
  count,
}: MatrixTrunkBlockRowProps) {
  return (
    <tr className="border-t border-default-200 bg-default-100">
      <td className={`px-2 py-1 align-middle ${MATRIX_COL_DIVIDER_CLASS}`}>
        <AppTooltip
          variant="dense"
          title={`Commits de ${branch}`}
          subtitle="Están directamente en esta rama — no entraron por un merge de otra"
          footer="Los que sí entraron por merge están agrupados en los bloques de abajo"
          placement="top"
        >
          <div className="w-full flex items-center gap-1.5 min-w-0 px-1 py-0.5 cursor-help">
            <GitBranch
              size={11}
              className="text-default-500 flex-shrink-0"
              aria-hidden="true"
            />
            <code className="text-[11px] font-mono text-default-700 truncate">
              {branch}
            </code>
            <span className="text-[10px] uppercase tracking-wide text-default-500 flex-shrink-0">
              directos
            </span>
            <span className="ml-auto pl-2 text-[10px] text-default-500 flex-shrink-0">
              {count} commit{count === 1 ? "" : "s"}
            </span>
          </div>
        </AppTooltip>
      </td>
      <td className={`px-2 py-1 ${MATRIX_COL_DIVIDER_CLASS}`} />
      <td className={`px-2 py-1 ${MATRIX_COL_DIVIDER_CLASS}`} />
    </tr>
  );
}
