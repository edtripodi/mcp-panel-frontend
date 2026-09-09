import { Button } from "@heroui/button";
import { ChevronDown, ChevronRight, Container, GitMerge } from "lucide-react";
import type { PlanKind } from "../../../../../api/types";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";
import { PlanChip } from "../../../../Pipeline/components/PlanChip";
import { formatDateTime } from "../../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../../Sandbox/utils/formatRelative";
import type { MatrixRow } from "../../../types/beCommitMatrix";
import { parseMergedBranchName } from "../../../utils/commitBranchOrigin";
import { ShaCode, shaEmphasisOf } from "../../../components/ShaCode";

export interface GitCellProps {
  row: MatrixRow;
  isExpanded: boolean;
  onToggleExpanded: () => void;
  onOpenPlan?: (planId: number, kind: PlanKind) => void;
}

/** Columna 1 de una fila de la matriz — el commit. Responde "qué se
 *  commiteó". Es el trigger de la expansión de la fila (chevron + toda la
 *  celda son clickeables).
 *
 *  En tail rows (`commit === null`) muestra el SHA que reportó la imagen con
 *  la nota "fuera del log": la fila existe justamente para que esa imagen no
 *  desaparezca de la vista. */
export function GitCell({
  row,
  isExpanded,
  onToggleExpanded,
  onOpenPlan,
}: GitCellProps) {
  const linked = row.commit?.linkedPlanRef ?? null;

  return (
    <div className="min-w-0">
      {/* El riel que ata la fila al accordion de su rama lo dibuja el `<td>`
          (ver `MatrixCommitRow`), no acá: tiene que nacer en el borde de la
          celda para quedar a plomo con el de la cabecera. Y el nombre de la
          rama NO se repite en la fila — se nombró una vez en la cabecera; era
          exactamente la redundancia que este rediseño saca. */}
      <div className="min-w-0 flex items-start gap-1">
      <Button
        size="sm"
        isIconOnly
        variant="light"
        className="min-w-6 w-6 h-6 flex-shrink-0"
        aria-label={isExpanded ? "Ocultar detalle" : "Ver detalle"}
        aria-expanded={isExpanded}
        onPress={onToggleExpanded}
      >
        {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
      </Button>
      {row.isMerge && <MergeMarker subject={row.commit?.subject ?? null} />}
      <div className="min-w-0 flex-1 space-y-0.5">
        {/* `items-start`: el subject puede ocupar dos líneas (`line-clamp-2`)
            para no truncar títulos largos; los chips de la derecha quedan
            top-aligned contra la primera línea, no centrados sobre el bloque
            de dos renglones. */}
        <div className="flex items-start gap-2 min-w-0">
          {row.sha ? (
            <span className="flex-shrink-0">
              <ShaCode
                sha={row.sha}
                emphasis={shaEmphasisOf(
                  row.sbx.isRunningInSbx,
                  row.prod.isCurrent,
                )}
              />
            </span>
          ) : (
            <code className="text-[13px] font-mono text-default-400 flex-shrink-0">
              —
            </code>
          )}
          {row.commit ? (
            // `text-[13px] leading-snug`: baja un paso desde `text-sm` (14px)
            // para alinear con la escala 11-12px del resto de la matriz
            // (SbxCell/ProdCell); el subject sigue siendo el texto principal
            // pero deja de sobresalir del resto de la fila.
            // `line-clamp-2 break-words`: hasta dos renglones, corta palabras
            // largas (paths, refs) sin desbordar la celda.
            <span className="flex-1 min-w-0 text-[13px] leading-snug text-foreground line-clamp-2 break-words">
              {row.commit.subject}
            </span>
          ) : (
            <TailRowHint row={row} />
          )}
          {linked && (
            <span className="flex-shrink-0">
              <PlanChip
                planId={linked.id}
                planKindHint={linked.kind}
                onOpen={
                  onOpenPlan ? (id) => onOpenPlan(id, linked.kind) : undefined
                }
              />
            </span>
          )}
        </div>
        {row.commit && (
          <div className="text-[11px] text-default-500 flex items-center gap-1.5 flex-wrap">
            <span>{row.commit.authorName}</span>
            <span className="text-default-400">·</span>
            <AppTooltip
              variant="action"
              title={formatDateTime(row.commit.at)}
              placement="top"
            >
              <span className="cursor-help">
                {formatRelative(row.commit.at)}
              </span>
            </AppTooltip>
          </div>
        )}
      </div>
      </div>
    </div>
  );
}

/** Marca la fila como **commit de merge**: no es trabajo, es lo que trajo una
 *  rama al tronco.
 *
 *  Va en `primary`, el mismo tono de los bloques de rama, y esa coherencia es
 *  el punto: en el tronco el marcador dice "acá entró una rama" y abajo los
 *  bloques `primary` son lo que entró. Antes de separarlos, el bloque caía
 *  justo debajo del merge y el vínculo se veía solo; ahora hay que declararlo.
 *
 *  Es un marcador y no un tercer tint de fila a propósito: el fondo de la fila
 *  ya responde "¿dónde corre esto?" (`secondary` sbx / `success` prod) y meter
 *  un tercer color en el mismo canal lo volvería ilegible. */
function MergeMarker({ subject }: { subject: string | null }) {
  const branch = subject ? parseMergedBranchName(subject) : null;
  return (
    <AppTooltip
      variant="dense"
      title="Commit de merge"
      subtitle={
        branch
          ? `Trajo la rama ${branch} al tronco — no es trabajo en sí`
          : "Trajo una rama al tronco — no es trabajo en sí"
      }
      footer="Los commits que entraron con él están en el bloque ⑂ de abajo"
      placement="top"
    >
      <span className="flex-shrink-0 mt-1 cursor-help" aria-label="Commit de merge">
        <GitMerge size={12} className="text-primary-500" />
      </span>
    </AppTooltip>
  );
}

function TailRowHint({ row }: { row: MatrixRow }) {
  if (row.sbx.latest) {
    return (
      <span className="text-[11px] text-default-500 italic inline-flex items-center gap-1 truncate">
        <Container size={11} aria-hidden="true" />
        imagen sin commit en el log del sandbox
      </span>
    );
  }
  return (
    <span className="text-[11px] text-default-500 italic truncate">
      deploy sin imagen en el registry
    </span>
  );
}
