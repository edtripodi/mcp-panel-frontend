import { Fragment, useCallback, useMemo, useState } from "react";
import type { Promotion } from "../../../../../api/types";
import {
  feMatrixGroupKey,
  type FeImageMatrix as FeImageMatrixModel,
} from "../../../types/feImageMatrix";
import { newestTagByPushedAt } from "./feMatrixCandidates";
import {
  FE_IMAGE_SUBCOLS,
  FE_IMAGE_SUBCOLS_TEMPLATE,
  FE_MATRIX_COLS,
  FE_MATRIX_COL_DIVIDER_CLASS,
  FE_MATRIX_GRID_TEMPLATE,
  FE_MATRIX_MIN_WIDTH_CLASS,
  FE_MATRIX_OVERHANG_PL_CLASS,
  FE_MATRIX_SCROLLBAR_VAR,
} from "./feMatrixCols";
import { MatrixExpandedRow } from "./MatrixExpandedRow";
import { MatrixGroupHeaderRow } from "./MatrixGroupHeaderRow";
import { MatrixImageRow } from "./MatrixImageRow";

export interface FeImageMatrixProps {
  matrix: FeImageMatrixModel;
  canMountSbx: boolean;
  canPromoteProd: boolean;
  /** `feMatrixGroupKey` de cada sección abierta. */
  openSectionKeys: ReadonlySet<string>;
  onToggleSection: (key: string) => void;
  /** `row.key` de la fila expandida. Una sola a la vez, serializada en la
   *  URL como `?c=<repo>::<tag>`. */
  expandedKey: string | null;
  onToggleExpanded: (key: string) => void;
  onRequestMount: (input: { repo: string; tag: string }) => void;
  onRequestPromote: (input: { repo: string; tag: string }) => void;
  /** Promociones filtrables por `(repo, tag)` — el orquestador las conoce
   *  todas del `ProdStatusItem.promotions.history`. */
  promotionsHistory: readonly Promotion[];
  /** Abrir el drawer de historial completo desde la fila expandida. */
  onOpenHistoryDrawer: () => void;
  /** Barra de banners inyectada por el orquestador. */
  banner: React.ReactNode;
  /** Empty state opcional cuando la matriz no tiene grupos (registro FE
   *  sin repos, o registry unreachable). */
  emptyState?: React.ReactNode;
}

/** Matriz image-céntrica del panel FE — clon estructural del `BeCommitMatrix`
 *  adaptado al mundo image-céntrico (una fila = un tag, un grupo = un repo).
 *
 *  Mismas invariantes que el BE:
 *  - `<table>` semántico (no `@heroui/table`) por la fila expandida `colSpan=3`.
 *  - `table-fixed` + `<colgroup>` (sin esto la expansión remide la tabla).
 *  - Banner + header viven FUERA del scroller — reserva `padding-right` con
 *    la CSS var del ancho de scrollbar para alinear los `%` con el `<colgroup>`.
 *
 *  A diferencia del BE, acá NO hay branch blocks: un repo tiene un flujo
 *  plano de tags, no una topología git — por eso no existe el
 *  `openBranchBlocks` ni el `MatrixTrunkBlockRow`. */
export function FeImageMatrix({
  matrix,
  canMountSbx,
  canPromoteProd,
  openSectionKeys,
  onToggleSection,
  expandedKey,
  onToggleExpanded,
  onRequestMount,
  onRequestPromote,
  promotionsHistory,
  onOpenHistoryDrawer,
  banner,
  emptyState,
}: FeImageMatrixProps) {
  const [scrollbarWidth, setScrollbarWidth] = useState(0);

  // Ref-callback con cleanup (React 19) — mismo patrón del BE. El resize
  // observer se remonta por scroller (uno por grupo abierto).
  const measureScroller = useCallback((node: HTMLDivElement) => {
    const measure = () => {
      const w = node.offsetWidth - node.clientWidth;
      setScrollbarWidth((prev) => (prev === w ? prev : w));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Índice de promociones por `${repo}::${tag}` — lo necesita la fila
  // expandida. Se cierra una vez por render de la matriz completa; se pasa
  // como slice ya filtrado a `MatrixExpandedRow` para evitar re-recorridos.
  const promotionsByRowKey = useMemo(() => {
    const map = new Map<string, Promotion[]>();
    for (const promo of promotionsHistory) {
      const key = `${promo.repo}::${promo.tag}`;
      const list = map.get(key);
      if (list) list.push(promo);
      else map.set(key, [promo]);
    }
    return map;
  }, [promotionsHistory]);

  // Newest tag por grupo — se calcula una vez y se propaga como bool a cada
  // fila para que `ImageCell` no reevalue por celda.
  const newestByRepo = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const group of matrix.groups) {
      map.set(
        group.repo,
        newestTagByPushedAt(group.rows.map((r) => r.image)),
      );
    }
    return map;
  }, [matrix.groups]);

  if (matrix.groups.length === 0 && emptyState) {
    return (
      <div
        data-fe-matrix-scroller
        className="flex-1 min-h-0 flex flex-col overflow-hidden"
      >
        <div className={`flex-shrink-0 ${FE_MATRIX_MIN_WIDTH_CLASS}`}>
          {banner}
        </div>
        {emptyState}
      </div>
    );
  }

  return (
    <div
      data-fe-matrix-scroller
      className="flex-1 min-h-0 flex flex-col overflow-hidden"
      style={
        { [FE_MATRIX_SCROLLBAR_VAR]: `${scrollbarWidth}px` } as React.CSSProperties
      }
    >
      <div className={`flex-shrink-0 ${FE_MATRIX_MIN_WIDTH_CLASS}`}>
        {banner}
      </div>

      <div
        data-fe-matrix-head
        className={`flex-shrink-0 grid bg-default-100 border-b border-divider ${FE_MATRIX_OVERHANG_PL_CLASS}`}
        style={{
          gridTemplateColumns: FE_MATRIX_GRID_TEMPLATE,
          paddingRight: `var(${FE_MATRIX_SCROLLBAR_VAR}, 0px)`,
        }}
        aria-hidden="true"
      >
        {FE_MATRIX_COLS.map((col) => (
          <div
            key={col.key}
            className={`px-2 py-1.5 font-semibold text-[10px] uppercase tracking-wide text-default-600 ${FE_MATRIX_COL_DIVIDER_CLASS}`}
          >
            {col.key === "image" ? (
              // Sub-header con las 4 sub-cols de la col Imagen (Tag / Pusheado
              // por / Cuándo / Digest) — mismo template que el `ImageCell`
              // para alineación al pixel.
              <div
                className="grid gap-2 min-w-0"
                style={{ gridTemplateColumns: FE_IMAGE_SUBCOLS_TEMPLATE }}
              >
                {FE_IMAGE_SUBCOLS.map((sub) => (
                  <span key={sub.key} className="truncate">
                    {sub.label}
                  </span>
                ))}
              </div>
            ) : (
              col.label
            )}
          </div>
        ))}
      </div>

      <div className="flex-1 min-h-0 flex flex-col overflow-y-auto overflow-x-hidden">
        {matrix.groups.map((group) => {
          const key = feMatrixGroupKey(group);
          const isOpen = openSectionKeys.has(key) && group.rows.length > 0;
          const newestTag = newestByRepo.get(group.repo) ?? null;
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
                  isCollapsed={!isOpen}
                  onToggleCollapsed={() => onToggleSection(key)}
                />
              </div>
              {isOpen && (
                <div
                  ref={measureScroller}
                  // `pl-2` extiende el clip-box del scroller 8px hacia la
                  // izquierda — necesario para que el pill de
                  // `RowStatusBadges` (que sale `-translate-x-1/2` = 8px del
                  // borde izq del <td>) no lo recorte el `overflow` de este
                  // scroller ni el `overflow-hidden` del contenedor
                  // `xl:col-span-4` de arriba. El mismo `pl-2` va al banner
                  // y al header de columnas — así el `<table>` interna
                  // (que empieza a x=8 del scroller) queda alineada al pixel
                  // con las 3 columnas de arriba (que también empiezan a
                  // x=8). Peculiaridad §12 CLAUDE.md — el BE lo evita al no
                  // usar `RowStatusBadges`, acá NO se puede (pedido del user).
                  className={`flex-1 min-h-0 overflow-y-auto [scrollbar-gutter:stable] ${FE_MATRIX_OVERHANG_PL_CLASS}`}
                >
                  <table className="w-full table-fixed text-xs border-collapse">
                    <colgroup>
                      {FE_MATRIX_COLS.map((col) => (
                        <col key={col.key} style={{ width: col.width }} />
                      ))}
                    </colgroup>
                    <thead className="sr-only">
                      <tr>
                        {FE_MATRIX_COLS.map((col) => (
                          <th key={col.key} scope="col">
                            {col.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {group.rows.map((row) => {
                        const isExpanded = expandedKey === row.key;
                        return (
                          <Fragment key={row.key}>
                            <MatrixImageRow
                              row={row}
                              isNewest={row.tag === newestTag}
                              isExpanded={isExpanded}
                              canMountSbx={canMountSbx}
                              canPromoteProd={canPromoteProd}
                              onToggleExpanded={() => onToggleExpanded(row.key)}
                              onRequestMount={onRequestMount}
                              onRequestPromote={onRequestPromote}
                            />
                            {isExpanded && (
                              <MatrixExpandedRow
                                row={row}
                                promotionsForTag={
                                  promotionsByRowKey.get(row.key) ?? []
                                }
                                onOpenHistoryDrawer={onOpenHistoryDrawer}
                              />
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
