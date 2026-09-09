import {
  FE_MATRIX_GRID_TEMPLATE,
  FE_MATRIX_OVERHANG_PL_CLASS,
  FE_MATRIX_SCROLLBAR_VAR,
} from "./feMatrixCols";

export interface MatrixBannerBarProps {
  image: React.ReactNode;
  sbx: React.ReactNode;
  prod: React.ReactNode;
}

/** Barra de banners de la matriz FE — un banner por columna, alineado con
 *  el `<colgroup>` de la tabla vía `FE_MATRIX_GRID_TEMPLATE`. Espejo del
 *  `MatrixBannerBar` del BE — misma razón para vivir fuera del `<th>`
 *  (accesibilidad + hit-testing) y misma reserva de padding-right para el
 *  scrollbar-gutter. El `pl-2` sale de `FE_MATRIX_OVERHANG_PL_CLASS`:
 *  espeja al mismo padding del scroller para no perder alineación al pixel
 *  entre banners y las 3 columnas de la tabla. */
export function MatrixBannerBar({ image, sbx, prod }: MatrixBannerBarProps) {
  return (
    <div
      data-fe-matrix-banner
      className={`sticky top-0 z-20 grid border-b border-divider bg-content1 divide-x divide-default-300 ${FE_MATRIX_OVERHANG_PL_CLASS}`}
      style={{
        gridTemplateColumns: FE_MATRIX_GRID_TEMPLATE,
        paddingRight: `var(${FE_MATRIX_SCROLLBAR_VAR}, 0px)`,
      }}
    >
      {image}
      {sbx}
      {prod}
    </div>
  );
}
