/** Anchos de las 3 columnas de la matriz BE (#2387). **Única fuente**: los
 *  consume el `<colgroup>` de la tabla y el grid de la barra de banners, que
 *  son dos elementos distintos y tienen que quedar alineados al pixel.
 *  Duplicar los números en Tailwind arbitrary values garantizaba que se
 *  desincronizaran en el primer ajuste.
 *
 *  `table-fixed` + `<colgroup>` es **obligatorio**: con `table-layout: auto`
 *  expandir una fila (que agrega una celda `colSpan=3` con más contenido)
 *  remide los anchos de toda la tabla y las columnas saltan. */

/** Reparto: Commit 70 / Sandbox 15 / Producción 15.
 *
 *  Iteración #3 (pedido del user, sobre #2): partiendo del 10/10 que
 *  aplastaba la info, subimos Sandbox y Producción a 15% cada una. Commit
 *  queda en 70% — sigue dominante para el subject + chips de rama, pero deja
 *  aire para que la version de Registry no trunque y la sub-col VPS no
 *  colisione con su vecina. Botones de acción siguen en **icon-only** con
 *  tooltip para el verbo: a ~7.5% por sub-col no entra `Icon + Construir`.
 *
 *  Producción se subdivide internamente en dos sub-columnas (`Registry` +
 *  `VPS`) dentro del mismo `<td>`; el `<colgroup>` sigue teniendo 3 pistas.
 *  Los sub-labels **viven dentro del banner de Producción** (`ProdBannerCell`)
 *  en un renglón con el mismo `grid grid-cols-2 gap-1` que usa el `<td>` de
 *  cada fila — así "Registry" y "VPS" caen encima de sus columnitas al pixel.
 *  El header de columnas (bajo el banner) queda con label único por columna
 *  (decisión del user: no meter sub-labels arriba porque forzaría un renglón
 *  auxiliar en Sandbox y engordaría toda la barra). */
export const MATRIX_COLS = [
  { key: "git", label: "Commit", width: "70%" },
  { key: "sbx", label: "Sandbox", width: "15%" },
  { key: "prod", label: "Producción", width: "15%" },
] as const;

export type MatrixColKey = (typeof MATRIX_COLS)[number]["key"];

/** Separador vertical entre columnas. **Única fuente**, igual que los anchos:
 *  lo aplican la barra de banners, el header de columnas y cada `<td>` de las
 *  filas, que son tres elementos distintos y tienen que dibujar la misma línea
 *  o la columna se ve quebrada al scrollear.
 *
 *  `border-default-300` y no `divider`: la matriz sólo tenía líneas
 *  **horizontales** (`border-default-200` entre filas) y el separador del
 *  banner era `divide-divider`, casi invisible. Con eso las 3 columnas se leían
 *  como una sola grilla de texto y costaba saber a qué columna pertenecía cada
 *  dato. La vertical va deliberadamente **un paso más fuerte** que la
 *  horizontal: la separación que importa acá es la de columnas (son tres
 *  preguntas distintas), no la de filas.
 *
 *  `last:border-r-0` para que la última columna no dibuje contra el borde del
 *  panel — se vería doble contra el `border` del contenedor. */
export const MATRIX_COL_DIVIDER_CLASS =
  "border-r border-default-300 last:border-r-0";

/** `grid-template-columns` de la barra de banners — espeja al `<colgroup>`.
 *
 *  `minmax(0, X%)` y no `X%` pelado: una pista de grid nunca baja del
 *  `min-content` de lo que contiene, y los banners tienen botones que no
 *  encogen (`Logs sbx`, `Logs prod`). Con los porcentajes solos, la barra se
 *  plantaba en ~1300px y arrastraba a todo el panel al desborde horizontal aun
 *  con la tabla ya adaptada. El `minmax(0, …)` le permite comprimirse y deja
 *  que el contenido de cada celda trunque o wrappee. */
export const MATRIX_GRID_TEMPLATE = MATRIX_COLS.map(
  (c) => `minmax(0, ${c.width})`,
).join(" ");

/** Ancho de la barra de scroll del scroller de la rama abierta, como CSS var.
 *
 *  **Por qué existe**: el banner y el header de columnas viven **fuera** del
 *  scroller (hay uno por rama, y el header es único para todas), así que miden
 *  el ancho completo del panel. Las tablas viven **dentro**, y ahí el
 *  `clientWidth` descuenta la barra de scroll. Medido en el panel real: banner
 *  y header 1759px, tabla 1742px ⇒ los `%` se calculan sobre bases distintas y
 *  las columnas se desalinean **progresivamente** (7px en el primer divisor,
 *  12px en el segundo, 16px en el borde derecho).
 *
 *  La solución es reservar el mismo hueco arriba: `padding-right` en el banner
 *  y en el header. Como es padding y no margin, el fondo y el `border-b`
 *  siguen llegando al borde — sólo se encoge la caja de contenido, que es la
 *  base de los `%` del grid.
 *
 *  Va junto con `scrollbar-gutter: stable` en el scroller: sin eso el hueco
 *  aparece y desaparece según si la rama abierta desborda, y las columnas del
 *  banner saltarían 17px al plegar una rama. */
export const MATRIX_SCROLLBAR_VAR = "--matrix-sbw";

/** Fallback del `top` de los `<th>` sticky mientras el `ResizeObserver` de
 *  `BeCommitMatrix` no midió la barra de banners (dos filas de contenido ≈
 *  72px). Sólo aplica al primer frame. */
export const MATRIX_BANNER_FALLBACK_H = 72;

/** La matriz **nunca** scrollea horizontal (decisión del user). Antes tenía
 *  `min-w-[1280px]`, el default del canon §7 para tablas densas, pero el panel
 *  vive en 9/10.25 del ancho de pantalla y ese mínimo disparaba scroll
 *  horizontal en cualquier viewport por debajo de ~1600px — o sea, casi
 *  siempre.
 *
 *  El costo de sacarlo es que las celdas comprimen: todo lo que puede quedar
 *  largo (subject, version, refs, labels de worktree) trunca con `min-w-0` +
 *  `truncate`, y los botones se quedan con el verbo solo. */
export const MATRIX_MIN_WIDTH_CLASS = "w-full";
