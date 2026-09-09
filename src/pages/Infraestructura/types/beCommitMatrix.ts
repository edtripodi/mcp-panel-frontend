import type { BeDeployRequest, BuildRequest } from "../../../api/types";
import type {
  LeaseLayerState,
  WorktreeCommitPreview,
} from "./beLayeredModel";

/** Modelo de la **matriz commit-céntrica** del panel BE (#2387).
 *
 *  Cambia el eje de la vista respecto del modelo de capas (#2359): ahí cada
 *  columna tenía su propia unidad (worktree / build / deploy) y el user
 *  cruzaba los tres ejes mentalmente. Acá hay UN eje — el commit. Una fila
 *  = un commit, y esa fila atraviesa las 3 columnas alineada:
 *
 *  ```
 *  1 · GIT            2 · SANDBOX              3 · PRODUCCIÓN
 *  ¿qué se commiteó?  ¿está construida la      ¿está corriendo en prod?
 *                      imagen de ESTE commit?
 *  ```
 *
 *  Es una capa de **proyección pura** encima de `BeLayeredModel`: no
 *  fetchea, no muta, sólo agrupa / dedupea / resuelve el ladder de acciones.
 *  Los componentes de `views/be-unified/matrix/` dependen de estos tipos y
 *  NO de `BeLayeredModel` (DIP: la vista no conoce el modelo de capas). */

/** Estado de la columna Sandbox para una fila. Responde "¿hay imagen de
 *  este commit?".
 *
 *  `partial_failure` del `BuildStatus` colapsa acá a `built` cuando quedó
 *  una `version` usable (algunos componentes pushearon) y a `failed` cuando
 *  no. El status crudo sigue disponible en `latest.status` — la celda pinta
 *  el `BuildStatusChip` real, así que la distinción no se pierde. */
export type SbxCellState =
  | "none"
  | "pending"
  | "running"
  | "failed"
  | "built";

/** Acción disponible en la columna Producción para una fila:
 *  - `none`   → no hay imagen deployable, o esta version ya corre.
 *  - `deploy` → hay imagen y nunca se deployó → 🚀 Deploy.
 *  - `revert` → hay imagen y ya estuvo deployada → ↩ Volver a esta versión
 *    (el "rollback" del BE ES un deploy a una version previa: mismo
 *    endpoint, tag distinto). */
export type ProdCellAction = "none" | "deploy" | "revert";

/** Celda Sandbox de una fila — todos los builds atribuidos a ese commit. */
export interface MatrixSbxCell {
  /** Builds del commit, más reciente primero. Vacío ⇒ `state === "none"`. */
  builds: BuildRequest[];
  /** `builds[0]`. Define el `state` de la celda. */
  latest: BuildRequest | null;
  state: SbxCellState;
  /** `version` de la imagen más reciente que la tenga (formato
   *  `YYYY-MM-DDtHHMM`). Es la llave para deployar. Null cuando ningún
   *  build del commit llegó a producir imagen. */
  version: string | null;
  /** True cuando el sandbox tiene aplicado ESTE commit (`appliedSha`).
   *  Resuelto por SHA contra el mount, **nunca** por pertenencia al grupo
   *  ganador del dedupe. */
  isRunningInSbx: boolean;
}

/** Celda Producción de una fila — deploys de la/s version/es del commit. */
export interface MatrixProdCell {
  /** Deploys de la version de este commit, más reciente primero. */
  deploys: BeDeployRequest[];
  /** True cuando la version de este commit es la que corre hoy en prod. */
  isCurrent: boolean;
  /** `created_at` del deploy más reciente. Null si nunca se deployó. */
  lastAt: string | null;
  action: ProdCellAction;
}

/** Una fila de la matriz. Normalmente un commit del log de un worktree;
 *  en los tail groups representa una imagen o un deploy sin commit local
 *  visible (para que no se pierda información en el medio). */
export interface MatrixRow {
  /** Clave estable para React y para el param `?c=` de la URL. Short SHA
   *  (7) cuando hay SHA; `b<buildId>` / `v<version>` en tail rows sin SHA. */
  key: string;
  /** Commit ready-to-render. Null en tail rows (imagen/deploy huérfano). */
  commit: WorktreeCommitPreview | null;
  /** SHA del commit (40 chars) o, en tail rows de imagen, el `result.sha`
   *  corto del build. Null en tail rows de deploy sin imagen. */
  sha: string | null;
  /** El commit tiene 2+ padres: es el **merge** que trajo una rama al tronco,
   *  no trabajo en sí. Es la contracara de `branchOrigin`: éste vive en el
   *  tronco y los que trajo viven en el bloque de la rama.
   *
   *  Se marca porque en el tronco un `Merge feat/x: …` se veía idéntico a un
   *  commit de trabajo, y desde que los bloques de rama bajaron al final ya no
   *  queda nada al lado que lo delate. False en tail rows (no salen del log). */
  isMerge: boolean;
  /** Rama de la que vino este commit, derivada de la topología del log
   *  (`utils/commitBranchOrigin.ts`). `null` = del tronco de la rama que
   *  estás mirando, que es el caso mayoritario y no lleva etiqueta.
   *
   *  El BE **no** manda este dato; se deriva del `parents[]` de cada commit.
   *  Ver el doc del util para el algoritmo y sus límites. */
  branchOrigin: string | null;
  sbx: MatrixSbxCell;
  prod: MatrixProdCell;
}

/** Un tramo de filas dentro de una rama (worktree).
 *
 *  - `trunk`  → los commits que están **directamente** en la rama que estás
 *    mirando (no entraron por un merge). Hay a lo sumo uno, y va **primero**.
 *  - `branch` → **todos** los commits que entraron por merges de una misma
 *    rama, juntos en un solo bloque plegable. Van debajo del tronco, uno
 *    después del otro.
 *
 *  Los dos motivos por los que esto no es "las filas en el orden del log":
 *  intercalados, los bloques de rama picaban la línea principal del worktree y
 *  no se entendía a qué rama pertenecía cada commit suelto; y la contigüidad
 *  del log **no alcanza** para agrupar, porque una rama mergeada N veces
 *  aparece en N tramos separados (medido en `boxit_v2`,
 *  `feat/reportes-whatsapp-boxit` caía en **4**). Ver `buildMatrixRowBlocks`. */
export type MatrixRowBlock =
  | { kind: "trunk"; rows: MatrixRow[] }
  | { kind: "branch"; branch: string; rows: MatrixRow[] };

/** Tipo de grupo. Los dos `orphan-*` son los **tail groups** que garantizan
 *  que nada quede fuera de la vista:
 *  - `orphan-images`  → builds cuyo SHA no matchea ningún commit visible
 *    (cayó fuera del log, o el worktree ya no existe).
 *  - `orphan-deploys` → deploys cuya `version` no matchea ningún build del
 *    cap de historial (o deploys externos hechos fuera del panel). */
export type MatrixGroupKind = "worktree" | "orphan-images" | "orphan-deploys";

export interface MatrixGroup {
  kind: MatrixGroupKind;
  /** Label del worktree, o el título del tail group. */
  label: string;
  branch: string | null;
  isCanonical: boolean;
  /** True cuando este worktree es el `applied_label` del mount. */
  isApplied: boolean;
  /** Lease del mount **sólo** cuando este grupo es su target; null en el
   *  resto. Así el header del grupo dibuja holder + TTL + release/steal sin
   *  que los demás grupos reciban el estado. */
  lease: LeaseLayerState | null;
  ahead: number | null;
  behind: number | null;
  headSha: string | null;
  headShort: string | null;
  dirty: boolean;
  /** True mientras el enriquecimiento git del worktree no llegó (ni
   *  `worktree_git` ni `recent_commits`) — la vista muestra skeleton en vez
   *  de "sin commits". */
  isLoadingCommits: boolean;
  /** Todas las filas del grupo, en el orden del log. Es la fuente para el
   *  conteo, el dedupe y los candidatos naturales de build/deploy — todo lo
   *  que no depende de cómo se agrupen visualmente. */
  rows: MatrixRow[];
  /** Las mismas filas, repartidas en tramos de tronco y bloques por rama de
   *  origen. Es lo que se renderiza. Partición exacta de `rows`: cada fila
   *  está en exactamente un bloque. */
  blocks: MatrixRowBlock[];
}

export interface BeCommitMatrix {
  /** Orden: worktrees (canonical → lease-holder → `head_at` desc) y después
   *  los tail groups. Los grupos de worktree se listan siempre (su header ya
   *  es información: rama, lease, ahead/behind); los tail groups sólo cuando
   *  tienen filas. */
  groups: MatrixGroup[];
  /** Filas de commit reales (excluye tail rows) — para el heading. */
  commitRowCount: number;
  orphanImageCount: number;
  orphanDeployCount: number;
}

/** El commit de una fila, resuelto con el contexto que sólo conoce **el
 *  grupo** (worktree, rama, si es su HEAD). Lo consumen las dos acciones que
 *  operan sobre un commit: `Subir a Sandbox` (col 1) y `Construir` (col 2),
 *  para que ninguna tenga que re-resolver nada ni pedirle al user que elija de
 *  nuevo lo que ya eligió. */
export interface MatrixCommitTarget {
  /** SHA completo cuando lo hay; en tail rows de imagen puede ser el short. */
  sha: string;
  /** Primeros 7 — para labels y mensajes. */
  short: string;
  commit: WorktreeCommitPreview | null;
  /** Worktree del que salió el commit. Null en los tail groups. */
  worktreeLabel: string | null;
  branch: string | null;
  /** El commit ES el HEAD de ese worktree ⇒ montarlo no requiere crear nada. */
  isWorktreeHead: boolean;
  isRunningInSbx: boolean;
}

/** Clave estable de una sección. Lleva el `kind` porque un worktree y un tail
 *  group podrían compartir label. Es la identidad del accordion: qué sección
 *  está abierta y a cuál apunta cada chip del índice. */
export function matrixGroupKey(group: MatrixGroup): string {
  return `${group.kind}:${group.label}`;
}

export const ORPHAN_IMAGES_LABEL = "Imágenes sin commit local";
export const ORPHAN_DEPLOYS_LABEL = "Deploys sin imagen en el registry";
