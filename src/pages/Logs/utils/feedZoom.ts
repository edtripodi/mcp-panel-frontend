// Zoom del feed de UN terminal. No es el zoom del browser ni el "maximizar"
// del workspace: es el tamaño de la letra de las líneas, que en una consola
// es la diferencia entre entrar 30 líneas o 45 en la misma altura.
//
// **Todo escala junto o el windowing se rompe.** El feed monta sólo las filas
// visibles y reserva el alto con `items.length * ROW_H`: si la letra crece y
// la fila no, el contenido se derrama y la cuenta del scroll deja de cerrar.
// Y si crece la fila pero no las columnas de ancho fijo, el timestamp wrapea
// —el bug histórico de `w-[86px]`— y estira la fila igual. Por eso cada nivel
// declara los tres números y no hay forma de tocar uno sin los otros.

export type LogsFeedZoom = "xs" | "sm" | "md" | "lg";

export interface FeedZoomSpec {
  /** Etiqueta del menú. */
  label: string;
  /** Clase de tamaño de la línea. */
  text: string;
  /** Alto exacto de fila, en px. El windowing depende de que TODOS los
   *  ítems midan esto: filas, dividers y marcas de lag. */
  rowH: number;
  /** Factor sobre los anchos base de columna, medidos a `text-[11px]`
   *  (`LOG_COLUMN_PX`). Para una fuente monoespaciada el ancho es lineal con
   *  el tamaño, así que el factor es exacto y no una estimación. */
  scale: number;
}

/** Los cuatro niveles. `md` es el default — la densidad que quedó del plan
 *  #2249, con un carácter de 6.60px medido en el browser. */
export const FEED_ZOOM_LEVELS: Record<LogsFeedZoom, FeedZoomSpec> = {
  xs: { label: "Muy compacto", text: "text-[10px]", rowH: 18, scale: 0.91 },
  sm: { label: "Compacto", text: "text-[11px]", rowH: 20, scale: 1 },
  md: { label: "Normal", text: "text-[12px]", rowH: 22, scale: 1.09 },
  lg: { label: "Grande", text: "text-[13px]", rowH: 24, scale: 1.18 },
};

/** Orden de menor a mayor, para el menú y para los atajos. */
export const FEED_ZOOM_ORDER: readonly LogsFeedZoom[] = ["xs", "sm", "md", "lg"];

export const DEFAULT_FEED_ZOOM: LogsFeedZoom = "sm";

export function isFeedZoom(raw: string | null | undefined): raw is LogsFeedZoom {
  return raw === "xs" || raw === "sm" || raw === "md" || raw === "lg";
}

export function feedZoomSpec(zoom: LogsFeedZoom): FeedZoomSpec {
  return FEED_ZOOM_LEVELS[zoom] ?? FEED_ZOOM_LEVELS[DEFAULT_FEED_ZOOM];
}
