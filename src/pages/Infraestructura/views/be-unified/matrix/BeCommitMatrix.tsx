import { Fragment, useCallback, useState } from "react";
import type { LocalDev, PlanKind } from "../../../../../api/types";
import {
  matrixGroupKey,
  type BeCommitMatrix as BeCommitMatrixModel,
  type MatrixCommitTarget,
  type MatrixGroup,
  type MatrixRow,
} from "../../../types/beCommitMatrix";
import { MatrixBranchBlockRow } from "./MatrixBranchBlockRow";
import { MatrixCommitRow } from "./MatrixCommitRow";
import { MatrixExpandedRow } from "./MatrixExpandedRow";
import { MatrixGroupHeaderRow } from "./MatrixGroupHeaderRow";
import { MatrixTrunkBlockRow } from "./MatrixTrunkBlockRow";
import {
  MATRIX_COLS,
  MATRIX_COL_DIVIDER_CLASS,
  MATRIX_GRID_TEMPLATE,
  MATRIX_MIN_WIDTH_CLASS,
  MATRIX_SCROLLBAR_VAR,
} from "./matrixCols";
import { shaMatches } from "../../../../../lib/shaMatch";

export interface BeCommitMatrixProps {
  matrix: BeCommitMatrixModel;
  serviceSlug: string;
  devsById: Map<number, LocalDev>;
  canBuildPush: boolean;
  canPromoteProd: boolean;
  canManageGrants: boolean;
  /** `matrixGroupKey` de cada sección abierta. Vacío = todas plegadas. */
  openSectionKeys: ReadonlySet<string>;
  onToggleSection: (key: string) => void;
  /** `row.key` de la fila expandida. Una sola a la vez, serializada en la URL
   *  como `?c=<short>` (decisión del user). */
  expandedKey: string | null;
  onToggleExpanded: (key: string) => void;
  onRequestBuild: (target: MatrixCommitTarget) => void;
  onRequestDeploy: (version: string) => void;
  onOpenPlan?: (planId: number, kind: PlanKind) => void;
  onOpsCompleted?: () => void;
  /** Banner bar, inyectada por el orquestador (ver `MatrixBannerBar`). */
  banner: React.ReactNode;
  /** Pie — el CTA "traer más commits". Lo provee el orquestador porque el
   *  `log_limit` es de las queries, no de la matriz. Va dentro del scroller de
   *  la rama abierta: es lo que trae más commits **de esa rama**. */
  footer?: React.ReactNode;
}

/** Matriz commit-céntrica del panel BE (#2387).
 *
 *  **`<table>` semántico, NO `@heroui/table`** — excepción documentada, mismo
 *  criterio que los charts hand-rolled: el collection API de react-aria asume
 *  una celda por columna por fila y pelea contra los `colSpan=3` de las filas
 *  expandidas.
 *
 *  **Sin scroll vertical general** (decisión del user), que es lo que el layout
 *  garantiza — no la exclusividad del accordion. Es una columna flex: los
 *  headers plegados quedan fijos arriba y abajo, y **cada** rama abierta toma
 *  su parte del medio con `flex-auto min-h-0` + su propio scroll interno. El
 *  alto total sigue siendo exactamente el del contenedor con una rama abierta o
 *  con cuatro; lo único que cambia es cuánto le toca a cada una.
 *
 *  Por eso el accordion **dejó de ser exclusivo**: la version que corre en prod
 *  y el commit que corre en el sandbox pueden vivir en worktrees distintos (o
 *  uno de ellos en un tail group, que es el caso que lo trajo), y con una sola
 *  sección abierta el panel no podía mostrar las dos cosas que existe para
 *  responder. `flex-auto` y no `flex-1`: con `basis: 0` las secciones se parten
 *  el espacio en partes iguales y un tail group de 3 filas se quedaba con la
 *  mitad del panel; con `basis: auto` el reparto sale de cuánto tiene cada una.
 *
 *  Hay una `<table>` por rama porque un `<tbody>` no puede scrollear sin
 *  desalinear las columnas; lo que las mantiene alineadas entre ramas son los
 *  anchos compartidos de `MATRIX_COLS` en cada `<colgroup>`. El header de cada
 *  rama vive fuera de su scroller, así queda fijo por estructura mientras se
 *  recorren sus commits — sin `sticky`, que reabriría la trampa §8-K. */
export function BeCommitMatrix({
  matrix,
  serviceSlug,
  devsById,
  canBuildPush,
  canPromoteProd,
  canManageGrants,
  openSectionKeys,
  onToggleSection,
  expandedKey,
  onToggleExpanded,
  onRequestBuild,
  onRequestDeploy,
  onOpenPlan,
  onOpsCompleted,
  banner,
  footer,
}: BeCommitMatrixProps) {
  /** Candidato natural de deploy: la fila cuya imagen corre en el sandbox y
   *  todavía no está en prod. Se resuelve una vez para toda la matriz — es
   *  "el próximo paso obvio", así que hay a lo sumo uno. */
  const deployCandidateKey = findDeployCandidateKey(matrix);
  /** Ídem para el build: el commit que el sandbox corre y del que todavía no
   *  hay imagen. Es la pregunta que trajo el user ("corre en sbx, ¿por qué no
   *  puedo deployar?"): el paso que falta es construir. */
  const buildCandidateKey = findBuildCandidateKey(matrix);
  /** Última sección abierta en el orden en que se renderizan — la que lleva el
   *  pie. Se resuelve recorriendo `matrix.groups` y no el `Set`, que no tiene
   *  orden propio. */
  const lastOpenKey =
    matrix.groups
      .filter((g) => g.rows.length > 0 && openSectionKeys.has(matrixGroupKey(g)))
      .map(matrixGroupKey)
      .at(-1) ?? null;

  /** Accordions de rama de origen **abiertos**, por `<sección>//<bloque>`.
   *  Arrancan todos cerrados: abierta, cada rama mete sus commits en el medio
   *  del tronco y la línea principal del worktree se pierde. Plegadas, el
   *  worktree se lee como su tronco + una lista ordenada de ramas — que es el
   *  pedido original ("mostrar las ramas por separado de manera ordenada").
   *  Lo que la rama plegada no puede esconder (que corra en sbx o en prod) sube
   *  a la cabecera como resumen; ver `MatrixBranchBlockRow`.
   *
   *  Múltiples abiertas a la vez, a diferencia del accordion de worktree, que
   *  es exclusivo. Ahí la exclusividad era estructural (sin ella el panel
   *  necesitaba scroll externo, que está prohibido); acá adentro ya hay un
   *  scroller, así que no hay nada que forzar y sí razón para comparar dos
   *  ramas abiertas.
   *
   *  Estado local y no en la URL: es preferencia de lectura momentánea, no algo
   *  que se comparta en un link (a diferencia del `?c=` de la fila expandida). */
  const [openBranchBlocks, setOpenBranchBlocks] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const toggleBranchBlock = useCallback((blockKey: string) => {
    setOpenBranchBlocks((prev) => {
      const next = new Set(prev);
      if (!next.delete(blockKey)) next.add(blockKey);
      return next;
    });
  }, []);

  /** Ancho de la barra de scroll de las ramas abiertas. El banner y el header
   *  de columnas lo reservan como `padding-right` para que sus `%` se calculen
   *  sobre la misma base que el `<colgroup>` de la tabla — si no, las columnas
   *  se desalinean progresivamente. Ver `MATRIX_SCROLLBAR_VAR`.
   *
   *  Un solo número para N scrollers: `scrollbar-gutter: stable` hace que el
   *  hueco sea idéntico en todos, así que la última medición sirve para
   *  cualquiera. Tampoco se resetea a 0 al plegar todo — dejarlo puesto evita
   *  que las columnas del banner salten. */
  const [scrollbarWidth, setScrollbarWidth] = useState(0);
  // Ref callback con **cleanup** (React 19) y no con el `null` de siempre: con
  // varias secciones abiertas hay un observer por scroller, y la firma vieja no
  // dice cuál se desmontó — el `disconnect()` incondicional del arranque
  // soltaba el observer de una sección que seguía viva.
  const measureScroller = useCallback((node: HTMLDivElement) => {
    const measure = () => {
      const w = node.offsetWidth - node.clientWidth;
      // Sólo actualizamos cuando cambia de verdad: el observer dispara en cada
      // resize del panel y un setState incondicional re-renderiza la matriz
      // entera al arrastrar el borde de la ventana.
      setScrollbarWidth((prev) => (prev === w ? prev : w));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      data-matrix-scroller
      className="flex-1 min-h-0 flex flex-col overflow-hidden"
      style={
        { [MATRIX_SCROLLBAR_VAR]: `${scrollbarWidth}px` } as React.CSSProperties
      }
    >
      <div className={`flex-shrink-0 ${MATRIX_MIN_WIDTH_CLASS}`}>{banner}</div>

      {/* Header de columnas: un grid con el MISMO template que el banner y que
          el `<colgroup>` de cada tabla. Vive fuera de las tablas porque hay una
          por rama y repetirlo en cada una lo duplicaría en pantalla. La
          semántica la aporta el `<thead>` sr-only de cada tabla. */}
      <div
        data-matrix-head
        className="flex-shrink-0 grid bg-default-100 border-b border-divider"
        style={{
          gridTemplateColumns: MATRIX_GRID_TEMPLATE,
          // Mismo hueco que reserva el scroller de la rama ⇒ los `%` se
          // calculan sobre la misma base que el `<colgroup>` de la tabla.
          paddingRight: `var(${MATRIX_SCROLLBAR_VAR}, 0px)`,
        }}
        aria-hidden="true"
      >
        {MATRIX_COLS.map((col) => (
          <div
            key={col.key}
            className={`px-2 py-1.5 font-semibold text-[10px] uppercase tracking-wide text-default-600 truncate ${MATRIX_COL_DIVIDER_CLASS}`}
          >
            {/* Sólo la col Commit lleva label acá. Sandbox y Producción ya
                se identifican en sus banners (el bloque arriba), y repetirlos
                acá era redundante. Los divs quedan vacíos para preservar el
                alto y los divisores verticales de la barra — el `<thead
                sr-only>` de cada tabla mantiene los nombres para lectores de
                pantalla. */}
            {col.key === "git" ? col.label : null}
          </div>
        ))}
      </div>

      {/* `overflow-y-auto` acá es una red de seguridad, no el modo normal:
          sólo entra en juego si los headers cerrados por sí solos no entran
          (muchas ramas + panel muy bajo). Con 1-4 secciones nunca aparece. */}
      <div className="flex-1 min-h-0 flex flex-col overflow-y-auto overflow-x-hidden">
        {matrix.groups.map((group) => {
          const key = matrixGroupKey(group);
          const isOpen = openSectionKeys.has(key) && group.rows.length > 0;
          // El CTA de "traer más commits" sube el `log_limit` de las queries,
          // que es **global** ("hasta N por worktree"): con varias secciones
          // abiertas se dibujaría una vez por sección para disparar la misma
          // acción. Va en la última abierta, que es donde cae al fondo de todo.
          const showFooter = isOpen && key === lastOpenKey;
          // Rama del worktree, para etiquetar su tronco. Null en los tail
          // groups: ahí "directos en Imágenes sin commit local" no diría nada.
          const trunkBranch =
            group.kind === "worktree" ? (group.branch ?? group.label) : null;
          return (
            <section
              key={key}
              className={
                isOpen ? "flex-auto min-h-0 flex flex-col" : "flex-shrink-0"
              }
            >
              <div className="flex-shrink-0">
                <MatrixGroupHeaderRow
                  group={group}
                  serviceSlug={serviceSlug}
                  devsById={devsById}
                  canManageGrants={canManageGrants}
                  isCollapsed={!isOpen}
                  onToggleCollapsed={() => onToggleSection(key)}
                  onOpsCompleted={onOpsCompleted}
                />
              </div>
              {isOpen && (
                <div
                  ref={measureScroller}
                  // `scrollbar-gutter: stable`: sin esto el hueco aparece y
                  // desaparece según si la rama desborda, y las columnas del
                  // banner saltarían al plegar una rama.
                  className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden [scrollbar-gutter:stable]"
                >
                  <table className="w-full table-fixed text-xs border-collapse">
                    {/* `table-fixed` + colgroup: sin esto, expandir una fila
                        remide los anchos de toda la tabla y las columnas
                        saltan. */}
                    <colgroup>
                      {MATRIX_COLS.map((col) => (
                        <col key={col.key} style={{ width: col.width }} />
                      ))}
                    </colgroup>
                    <thead className="sr-only">
                      <tr>
                        {MATRIX_COLS.map((col) => (
                          <th key={col.key} scope="col">
                            {col.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    {group.blocks.map((block, blockIdx) => {
                      const blockKey =
                        block.kind === "branch"
                          ? `b:${block.branch}`
                          : `t:${blockIdx}`;
                      const openKey = `${key}//${blockKey}`;
                      // La rama que contiene la fila expandida se abre sí o
                      // sí: el `?c=` de la URL es un deep link y tiene que
                      // resolver aunque su rama esté plegada por default.
                      const isBlockOpen =
                        block.kind !== "branch" ||
                        openBranchBlocks.has(openKey) ||
                        (expandedKey != null &&
                          block.rows.some((r) => r.key === expandedKey));
                      return (
                        // Un `<tbody>` por bloque: es el agrupamiento
                        // semántico del accordion. Varios `<tbody>` en una
                        // misma tabla son HTML válido y no tocan el
                        // `<colgroup>`, así que las columnas siguen alineadas.
                        <tbody key={blockKey}>
                          {block.kind === "trunk" && trunkBranch != null && (
                            <MatrixTrunkBlockRow
                              branch={trunkBranch}
                              count={block.rows.length}
                            />
                          )}
                          {block.kind === "branch" && (
                            <MatrixBranchBlockRow
                              branch={block.branch}
                              count={block.rows.length}
                              isOpen={isBlockOpen}
                              onToggle={() => toggleBranchBlock(openKey)}
                              {...summarizeBlock(block.rows)}
                            />
                          )}
                          {isBlockOpen &&
                            block.rows.map((row) => {
                              const isExpanded = expandedKey === row.key;
                              const target = commitTargetOf(row, group);
                              return (
                                <Fragment key={row.key}>
                                  <MatrixCommitRow
                                    row={row}
                                    serviceSlug={serviceSlug}
                                    isExpanded={isExpanded}
                                    onToggleExpanded={() =>
                                      onToggleExpanded(row.key)
                                    }
                                    canBuildPush={canBuildPush}
                                    canPromoteProd={canPromoteProd}
                                    isDeployCandidate={
                                      row.key === deployCandidateKey
                                    }
                                    isBuildCandidate={
                                      row.key === buildCandidateKey
                                    }
                                    target={target}
                                    onRequestBuild={onRequestBuild}
                                    onRequestDeploy={onRequestDeploy}
                                    onOpenPlan={onOpenPlan}
                                  />
                                  {isExpanded && (
                                    <MatrixExpandedRow
                                      row={row}
                                      serviceSlug={serviceSlug}
                                      worktreeLabel={
                                        group.kind === "worktree"
                                          ? group.label
                                          : null
                                      }
                                      onOpenPlan={onOpenPlan}
                                    />
                                  )}
                                </Fragment>
                              );
                            })}
                        </tbody>
                      );
                    })}
                  </table>
                  {showFooter && footer}
                </div>
              )}
            </section>
          );
        })}

        {matrix.groups.length === 0 && (
          <p className="px-3 py-8 text-center text-default-500">
            Sin worktrees en el sandbox de este backend.
          </p>
        )}
      </div>
    </div>
  );
}

/** Secciones que el panel abre solo al entrar: **la que corre en el sandbox y
 *  la que corre en producción**. Son las dos preguntas que el panel existe para
 *  responder, y no siempre viven en el mismo worktree — el caso que trajo esto
 *  tenía el commit del sandbox en `canonical` y la version de prod en el tail
 *  group de imágenes sin commit local, así que con el accordion exclusivo era
 *  imposible ver las dos.
 *
 *  Casi siempre son la misma sección (o una sola, si nada corre en prod). Si no
 *  corre nada en ningún lado — backend recién registrado, o el sandbox libre —
 *  cae a la primera sección con commits: abrir una vacía deja el panel en
 *  blanco. */
export function defaultOpenSectionKeys(
  matrix: BeCommitMatrixModel,
): Set<string> {
  const keys = new Set<string>();
  for (const group of matrix.groups) {
    if (group.rows.length === 0) continue;
    if (group.rows.some((r) => r.sbx.isRunningInSbx || r.prod.isCurrent)) {
      keys.add(matrixGroupKey(group));
    }
  }
  if (keys.size === 0) {
    const first = matrix.groups.find((g) => g.rows.length > 0);
    if (first) keys.add(matrixGroupKey(first));
  }
  return keys;
}

/** Lo que la cabecera de una rama plegada tiene que seguir contando. Sin esto,
 *  plegar por default escondería justo lo que el panel existe para responder:
 *  dónde corre cada cosa. */
function summarizeBlock(rows: readonly MatrixRow[]) {
  let runsInSbx = false;
  let runsInProd = false;
  let builtCount = 0;
  for (const row of rows) {
    if (row.sbx.isRunningInSbx) runsInSbx = true;
    if (row.prod.isCurrent) runsInProd = true;
    if (row.sbx.version != null) builtCount += 1;
  }
  return { runsInSbx, runsInProd, builtCount };
}

function findDeployCandidateKey(matrix: BeCommitMatrixModel): string | null {
  for (const group of matrix.groups) {
    for (const row of group.rows) {
      if (row.sbx.isRunningInSbx && row.prod.action === "deploy") {
        return row.key;
      }
    }
  }
  return null;
}

/** El commit que corre en el sandbox y todavía no tiene imagen: correr en el
 *  sandbox NO alcanza para deployar (el sandbox corre el código del worktree
 *  vía compose; prod corre una imagen del registry), así que el próximo paso
 *  es construirla. */
function findBuildCandidateKey(matrix: BeCommitMatrixModel): string | null {
  for (const group of matrix.groups) {
    for (const row of group.rows) {
      if (row.sbx.isRunningInSbx && row.sbx.version == null && row.sha) {
        return row.key;
      }
    }
  }
  return null;
}

function commitTargetOf(
  row: MatrixRow,
  group: MatrixGroup,
): MatrixCommitTarget | null {
  if (!row.sha) return null;
  const isWorktree = group.kind === "worktree";
  return {
    sha: row.sha,
    short: row.commit?.short ?? row.sha.slice(0, 7),
    commit: row.commit,
    worktreeLabel: isWorktree ? group.label : null,
    branch: isWorktree ? group.branch : null,
    // Prefijo y no igualdad: `group.headSha` viene de git (40) y `row.sha`
    // puede ser el short de un build (7). Ver `lib/shaMatch.ts`.
    isWorktreeHead: isWorktree && shaMatches(row.sha, group.headSha),
    isRunningInSbx: row.sbx.isRunningInSbx,
  };
}
