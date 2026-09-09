/** Anchos de las 3 columnas de la matriz FE — espejo estructural del BE
 *  (ver `views/be-unified/matrix/matrixCols.ts`) con el reparto pedido por
 *  el user (2026-08-27): Imagen 65 / Sandbox 17.5 / Producción 17.5.
 *
 *  El BE reparte 70/15/15 porque su col 3 tiene sub-columnas (Registry+VPS)
 *  con dos botones que compiten por 15%. Acá el FE no tiene sub-cols: la
 *  Sandbox y la Producción llevan un solo botón cada una, pero **el nombre
 *  del pusher** en la col Imagen es más corto que un subject de commit, así
 *  que le sobran 5% que la Sandbox y la Prod usan mejor.
 *
 *  Mismas invariantes que el BE: **única fuente** (banner + colgroup +
 *  header comparten estos anchos y clase de divider), `table-fixed +
 *  <colgroup>` obligatorios (sin eso, expandir la fila colSpan=3 remide la
 *  tabla y las columnas saltan), `minmax(0, X%)` para tolerar botones que
 *  no encogen. */
export const FE_MATRIX_COLS = [
  { key: "image", label: "Imagen", width: "65%" },
  { key: "sbx", label: "Sandbox", width: "17.5%" },
  { key: "prod", label: "Producción", width: "17.5%" },
] as const;

export type FeMatrixColKey = (typeof FE_MATRIX_COLS)[number]["key"];

/** Separador vertical entre columnas — misma tonalidad que el BE (una linea
 *  clase más fuerte que `divider`, para que la lectura vertical de la matriz
 *  gane sobre la horizontal). */
export const FE_MATRIX_COL_DIVIDER_CLASS =
  "border-r border-default-300 last:border-r-0";

/** `grid-template-columns` de la barra de banners — espeja al `<colgroup>`
 *  de la tabla. `minmax(0, …)` permite comprimir cuando los botones del
 *  banner no entran. */
export const FE_MATRIX_GRID_TEMPLATE = FE_MATRIX_COLS.map(
  (c) => `minmax(0, ${c.width})`,
).join(" ");

/** CSS var con el ancho del scrollbar del scroller de imágenes. Reservado
 *  como padding-right en banner + header para que los `%` se calculen sobre
 *  la misma base que el `<colgroup>` de la tabla. Ver la nota extensa del
 *  BE (`MATRIX_SCROLLBAR_VAR`) — misma razón, sólo cambia el nombre.
 *
 *  Nombre distinto al del BE (`--matrix-sbw`) para que un panel FE embebido
 *  cerca del BE no herede su valor por CSS cascade. */
export const FE_MATRIX_SCROLLBAR_VAR = "--fe-matrix-sbw";

/** Fallback del `top` de los `<th>` sticky mientras el `ResizeObserver` no
 *  midió la barra de banners (dos filas de contenido ≈ 72px). */
export const FE_MATRIX_BANNER_FALLBACK_H = 72;

/** La matriz nunca scrollea horizontal. Misma decisión que el BE — el panel
 *  vive en 9/10 del ancho de pantalla y `min-w-[1280px]` disparaba scroll
 *  horizontal en cualquier viewport bajo ~1600px. */
export const FE_MATRIX_MIN_WIDTH_CLASS = "w-full";

/** Sub-columnas dentro de la celda "Imagen" (col 1). El user pidió el
 *  formato tabular del ex-`SbxFeDetailPanel` — Tag / Pusheado por / Cuándo
 *  / Digest — dentro de la única `<td>` del `<colgroup>` de 3 cols. Se
 *  aplica igual en el `<td>` de cada fila y en el sub-header de columnas
 *  (dentro del div del header general) para alineación al pixel.
 *
 *  Anchos elegidos con el ex-`ImageRow` como referencia: Tag y Digest son
 *  los datos densos (font-mono + chips), Pusheado por y Cuándo son de
 *  ancho medio. La primera sub-col (Tag) se lleva más aire porque además
 *  hospeda el chip "más nueva" y el ícono `Info` de pre-atribución. */
export const FE_IMAGE_SUBCOLS = [
  { key: "tag", label: "Tag", width: "30%" },
  { key: "pushedBy", label: "Pusheado por", width: "25%" },
  { key: "when", label: "Cuándo", width: "20%" },
  { key: "digest", label: "Digest", width: "25%" },
] as const;

export const FE_IMAGE_SUBCOLS_TEMPLATE = FE_IMAGE_SUBCOLS.map(
  (c) => `minmax(0, ${c.width})`,
).join(" ");

/** Overhang del `RowStatusBadges` — el pill de 16px sale `-translate-x-1/2`
 *  = 8px hacia afuera del borde izquierdo de la fila. Extender el clip box
 *  del scroller de la matriz (y el padding equivalente del banner + header)
 *  con este ancho evita que un ancestro con `overflow-hidden` recorte los
 *  badges de las filas con `sbx.isMounted` / `prod.isCurrent`.
 *
 *  Ver peculiaridad §12 del CLAUDE.md del proyecto: mismo patrón que
 *  `MountHistoryTable` / `BeCommitMatrix` (que evitó el problema
 *  omitiendo `RowStatusBadges`); acá NO se puede omitir porque el user
 *  pidió los badges. */
export const FE_MATRIX_OVERHANG_PL_CLASS = "pl-2";
