import { Chip } from "@heroui/chip";
import { ChevronDown, ChevronRight, GitMerge } from "lucide-react";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";
import { MATRIX_COL_DIVIDER_CLASS } from "./matrixCols";

export interface MatrixBranchBlockRowProps {
  branch: string;
  count: number;
  isOpen: boolean;
  onToggle: () => void;
  /** Resumen del bloque. Se pinta **sólo plegado**: abierto, el tint por celda
   *  de cada fila ya lo dice y repetirlo acá sería la redundancia que este
   *  rediseño vino a sacar. */
  runsInSbx: boolean;
  runsInProd: boolean;
  builtCount: number;
}

/** Cabecera del accordion de una **rama de origen** dentro del log de un
 *  worktree — el sub-nivel de agrupamiento de la matriz.
 *
 *  Agrupa **todos** los commits que entraron por merges de esa rama, aunque el
 *  log los emita en tramos separados (una rama mergeada 4 veces aparecía 4
 *  veces; ver `buildMatrixRowBlocks`). Por eso lleva el count: es el total de
 *  la rama, no el del tramo.
 *
 *  **Tres `<td>`, no un `colSpan=3`**: el `colSpan` cortaba las líneas de
 *  columna en cada cabecera y la grilla se leía quebrada al scrollear. Con tres
 *  celdas las líneas siguen de largo y, de paso, cada señal del resumen cae
 *  bajo la columna que la explica — que es la gramática del panel (col 2 =
 *  imagen, col 3 = prod).
 *
 *  Es una fila y no un bloque fuera de la tabla como el header de worktree:
 *  éste vive **dentro** del scroller de su rama y tiene que scrollear con sus
 *  commits. Deliberadamente más liviano que `MatrixGroupHeaderRow` (riel de
 *  3px contra 4, sin acciones, `text-[11px]`) para que la jerarquía se lea
 *  sola: rama del sandbox > rama de origen > commit. */
export function MatrixBranchBlockRow({
  branch,
  count,
  isOpen,
  onToggle,
  runsInSbx,
  runsInProd,
  builtCount,
}: MatrixBranchBlockRowProps) {
  // `bg-primary-100` y no `primary-50`: medido en el tema oscuro del panel, el
  // 50 daba rgb(12,26,46) contra un fondo rgb(15,21,33) — una diferencia que no
  // se ve. El 100 (rgb(14,36,64)) sí lee como banda.
  return (
    <tr className="border-t border-default-200 bg-primary-100">
      {/* El riel de 3px arranca acá y sigue en el `<td>` de cada commit del
          bloque (ver `MatrixCommitRow`): es lo que dibuja el cuerpo del
          accordion. Donde el riel se corta, terminó la rama. */}
      <td
        className={`px-2 py-1 align-middle border-l-[3px] border-l-primary-500 ${MATRIX_COL_DIVIDER_CLASS}`}
      >
        <AppTooltip
          variant="dense"
          title={`Rama ${branch}`}
          subtitle={`${count} commit${count === 1 ? "" : "s"} que entraron por merge de esta rama`}
          footer="Derivado de la topología del log — el backend no manda la rama de cada commit"
          placement="top"
        >
          <button
            type="button"
            className="w-full flex items-center gap-1.5 min-w-0 rounded px-1 py-0.5 hover:bg-primary-200/50"
            aria-expanded={isOpen}
            onClick={onToggle}
          >
            {isOpen ? (
              <ChevronDown size={12} className="text-primary-600 flex-shrink-0" />
            ) : (
              <ChevronRight
                size={12}
                className="text-primary-600 flex-shrink-0"
              />
            )}
            <GitMerge
              size={11}
              className="text-primary-500 flex-shrink-0"
              aria-hidden="true"
            />
            <code className="text-[11px] font-mono text-primary-700 truncate">
              {branch}
            </code>
            <span className="ml-auto pl-2 text-[10px] text-default-500 flex-shrink-0">
              {count} commit{count === 1 ? "" : "s"}
            </span>
          </button>
        </AppTooltip>
      </td>
      <td className={`px-2 py-1 align-middle ${MATRIX_COL_DIVIDER_CLASS}`}>
        {!isOpen && <SbxSummary runsInSbx={runsInSbx} builtCount={builtCount} />}
      </td>
      <td className={`px-2 py-1 align-middle ${MATRIX_COL_DIVIDER_CLASS}`}>
        {!isOpen && runsInProd && (
          <Chip size="sm" variant="flat" color="success">
            corre en prod
          </Chip>
        )}
      </td>
    </tr>
  );
}

/** Lo que la rama plegada no puede esconder: que el sandbox esté corriendo uno
 *  de sus commits. Sin esto, plegar por default borraría de la vista la
 *  pregunta central del panel. */
function SbxSummary({
  runsInSbx,
  builtCount,
}: {
  runsInSbx: boolean;
  builtCount: number;
}) {
  if (runsInSbx) {
    return (
      <Chip size="sm" variant="flat" color="secondary">
        corre en sbx
      </Chip>
    );
  }
  if (builtCount > 0) {
    return (
      <span className="text-[11px] text-default-500">
        {builtCount} con imagen
      </span>
    );
  }
  return null;
}
