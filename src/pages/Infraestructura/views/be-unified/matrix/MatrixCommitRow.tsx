import type { PlanKind } from "../../../../../api/types";
import type {
  MatrixCommitTarget,
  MatrixRow,
} from "../../../types/beCommitMatrix";
import { GitCell } from "./GitCell";
import { MATRIX_COL_DIVIDER_CLASS } from "./matrixCols";
import { ProdCell } from "./ProdCell";
import { SbxCell } from "./SbxCell";

export interface MatrixCommitRowProps {
  row: MatrixRow;
  serviceSlug: string;
  isExpanded: boolean;
  onToggleExpanded: () => void;
  canBuildPush: boolean;
  canPromoteProd: boolean;
  isDeployCandidate: boolean;
  isBuildCandidate: boolean;
  /** Commit de esta fila con su contexto de grupo. Lo consumen el `Probar en
   *  Sandbox` de la col 2 y el `🔨` de la col 3. Null en tail rows sin SHA. */
  target: MatrixCommitTarget | null;
  onRequestBuild: (target: MatrixCommitTarget) => void;
  onRequestDeploy: (version: string) => void;
  onOpenPlan?: (planId: number, kind: PlanKind) => void;
}

/** Una fila = un commit, atravesando las 3 columnas alineada.
 *
 *  **Tint por celda para el sandbox, por fila para prod y para builds rotos**.
 *  Iteración post-#2436-follow: cuando la version de este commit corre en prod
 *  (`prod.isCurrent`) se tinta la fila entera `success` — es la señal que las
 *  DOS sub-columnas de Producción (Registry + VPS) están comunicando a la vez
 *  ("esta imagen existe y es la que está corriendo"), así que el tint es de la
 *  fila y no de una celda. La col Sandbox mantiene su tint por celda
 *  (`secondary` cuando `isRunningInSbx`): sigue siendo una respuesta de esa
 *  columna, y sobrepone al row tint success cuando pasan las dos (el sandbox
 *  corre esto Y prod también) porque `<td>` se pinta encima de `<tr>`.
 *
 *  Un build fallido no es "corre acá / corre allá": es "la fila no avanza".
 *  No hay imagen, Registry queda vacío y VPS también. Por eso se tinta el
 *  `<tr>` `danger` y gana sobre `success` en el poco probable caso simultáneo.
 *
 *  `align-top` en los `<td>`: la col 1 suele ser más alta (subject que
 *  wrappea) y `align-middle` rompería la lectura "misma fila = mismo commit". */
export function MatrixCommitRow({
  row,
  serviceSlug,
  isExpanded,
  onToggleExpanded,
  canBuildPush,
  canPromoteProd,
  isDeployCandidate,
  isBuildCandidate,
  target,
  onRequestBuild,
  onRequestDeploy,
  onOpenPlan,
}: MatrixCommitRowProps) {
  // El tint pinta el borde **izquierdo** de la celda; el separador de columna
  // es el **derecho**. Son bordes distintos, así que conviven sin pelearse:
  // el `border-l-4` de color marca dónde corre el commit y el `border-r` gris
  // sigue delimitando la columna.
  const sbxTint = row.sbx.isRunningInSbx
    ? "bg-secondary-50 border-l-4 border-l-secondary"
    : "";
  // Cuerpo del accordion de rama: el mismo riel que abre
  // `MatrixBranchBlockRow`, continuado fila por fila. Vive en el `<td>` y no
  // dentro de `GitCell` para que arranque en el borde de la celda y quede a
  // plomo con el de la cabecera; adentro del contenido nacía corrido.
  const branchRail = row.branchOrigin
    ? "border-l-[3px] border-l-primary-300"
    : "";
  // Bloquea el 🔨 y decora el hint: sólo con `false` explícito. `null`
  // (backend viejo, commit sintetizado desde `wt.git.head_*`) NO bloquea —
  // degrada al 400 `ref_not_in_remote` del BE con copy user-friendly (F6).
  const isLocalOnly = row.commit?.inRemote === false;
  // Un solo `bg-*` en el `<tr>`, elegido acá y no encadenando clases: dos
  // utilidades de fondo en el mismo elemento las resuelve el orden del CSS de
  // Tailwind, no el orden en que se escriben, y cuál gana deja de ser evidente
  // al leer el componente.
  // `danger-50` pleno y no `/60`: medido sobre el fondo del panel en tema
  // oscuro, el 60% daba rgb(39,12,19) contra rgb(10,15,25) — el mismo delta que
  // los tints de celda (`success-50` +31, `secondary-50` +33), que están bien
  // para responder "dónde corre" pero se quedan cortos para una fila entera que
  // avisa que algo se rompió. Pleno da rgb(58,10,15) y se lee de un barrido.
  // Prioridad: `failed` (danger, la fila está trabada) > `prod.isCurrent`
  // (success, esta version corre en prod) > expandida > default. El tint
  // success entra por `border-l-4` **al comienzo de la col Sandbox** —
  // señaliza "esta es la que corre en prod" sin pisar la primera columna
  // (Commit) que lleva el rail primary del accordion de rama.
  const rowTint =
    row.sbx.state === "failed"
      ? "bg-danger-50 hover:bg-danger-100"
      : row.prod.isCurrent
        ? "bg-success-50 hover:bg-success-100"
        : isExpanded
          ? "bg-default-50/60"
          : "hover:bg-default-50/40";

  return (
    <tr className={`border-t border-default-200 transition-colors ${rowTint}`}>
      <td
        className={`px-2 py-1.5 align-top ${branchRail} ${MATRIX_COL_DIVIDER_CLASS}`}
      >
        <GitCell
          row={row}
          isExpanded={isExpanded}
          onToggleExpanded={onToggleExpanded}
          onOpenPlan={onOpenPlan}
        />
      </td>
      <td className={`px-2 py-1.5 align-top ${MATRIX_COL_DIVIDER_CLASS} ${sbxTint}`}>
        <SbxCell
          row={row}
          serviceSlug={serviceSlug}
          target={target}
        />
      </td>
      <td className={`px-2 py-1.5 align-top ${MATRIX_COL_DIVIDER_CLASS}`}>
        <ProdCell
          serviceSlug={serviceSlug}
          row={row}
          canPromoteProd={canPromoteProd}
          canBuildPush={canBuildPush}
          isDeployCandidate={isDeployCandidate}
          isBuildCandidate={isBuildCandidate}
          isLocalOnly={isLocalOnly}
          buildTarget={target}
          onRequestBuild={onRequestBuild}
          onRequestDeploy={onRequestDeploy}
        />
      </td>
    </tr>
  );
}
