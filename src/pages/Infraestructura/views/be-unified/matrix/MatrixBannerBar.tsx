import { MATRIX_GRID_TEMPLATE, MATRIX_SCROLLBAR_VAR } from "./matrixCols";

export interface MatrixBannerBarProps {
  git: React.ReactNode;
  sbx: React.ReactNode;
  prod: React.ReactNode;
}

/** Barra de banners de la matriz BE — un banner por columna, alineado con el
 *  `<colgroup>` de la tabla vía `MATRIX_GRID_TEMPLATE`.
 *
 *  **Por qué es una barra aparte y no vive dentro del `<th>`**: un `<th>` con
 *  estado vivo + `<Button>` se re-anuncia en cada celda con lector de
 *  pantalla (el header es el nombre accesible de la columna) y compite por
 *  hit-testing con lo que scrollea debajo.
 *
 *  Dos niveles sticky apilados: esta barra en `z-20`, el `<thead>` de la
 *  tabla en `z-10`. Mismo patrón que la excepción ya documentada de
 *  `MountHistoryTable`. El orden importa: la barra va **antes** en el DOM y
 *  con `z` mayor, así el thead pasa por debajo al scrollear. */
export function MatrixBannerBar({ git, sbx, prod }: MatrixBannerBarProps) {
  return (
    <div
      data-matrix-banner
      /* `divide-default-300` y no `divide-divider`: la línea de columna es la
         misma en las 3 capas (banner / header / filas) y tiene que verse.
         Ver `MATRIX_COL_DIVIDER_CLASS`. */
      className="sticky top-0 z-20 grid border-b border-divider bg-content1 divide-x divide-default-300"
      style={{
        gridTemplateColumns: MATRIX_GRID_TEMPLATE,
        // El banner vive FUERA del scroller de la rama, así que mide el ancho
        // completo del panel mientras la tabla mide `clientWidth` (sin la
        // barra de scroll). Reservar el mismo hueco acá es lo que alinea las 3
        // columnas con sus banners. Es `padding` y no `margin` a propósito: el
        // fondo y el `border-b` siguen llegando al borde del panel.
        paddingRight: `var(${MATRIX_SCROLLBAR_VAR}, 0px)`,
      }}
    >
      {git}
      {sbx}
      {prod}
    </div>
  );
}
