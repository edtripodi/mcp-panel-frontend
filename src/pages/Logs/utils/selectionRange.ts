import type { LogLineVM } from "../types/logLine";

/** Selección por rango del feed: dos anclas, no una lista.
 *
 *  **No se guarda un `Set` de ids en estado.** El buffer del vivo recibe
 *  líneas todo el tiempo y el histórico se recorta con "limpiar" o al
 *  cambiar la ventana: un `Set` guardado se desincronizaría con la lista
 *  real. Con dos ids el rango se **deriva en render** y siempre describe lo
 *  que hay. */
export interface LineSelection {
  /** Dónde empezó (click simple). */
  anchorId: string | null;
  /** Dónde termina (Shift+click). */
  focusId: string | null;
}

export const EMPTY_LINE_SELECTION: LineSelection = {
  anchorId: null,
  focusId: null,
};

export function hasSelection(sel: LineSelection): boolean {
  return sel.anchorId !== null || sel.focusId !== null;
}

/** Las líneas del rango, en el orden en que están en pantalla.
 *
 *  Si una de las dos anclas ya no está en la lista (se fue por el cap del
 *  ring, por "limpiar" o por un cambio de filtros), el rango colapsa a la
 *  que sobrevive en vez de desaparecer: lo que quedaba seleccionado y sigue
 *  visible se puede copiar igual. */
export function selectedLines(
  lines: readonly LogLineVM[],
  sel: LineSelection,
): LogLineVM[] {
  if (!hasSelection(sel)) return [];
  const found: number[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const id = lines[i].id;
    if (id === sel.anchorId || id === sel.focusId) found.push(i);
    if (found.length === 2) break;
  }
  if (found.length === 0) return [];
  const lo = Math.min(...found);
  const hi = Math.max(...found);
  return lines.slice(lo, hi + 1);
}

export function toIdSet(lines: readonly LogLineVM[]): ReadonlySet<string> {
  return new Set(lines.map((l) => l.id));
}

/** Click simple ancla; `Shift`+click mueve el extremo. Sin ancla previa, el
 *  `Shift` se comporta como un click simple — no hay desde dónde extender. */
export function nextSelection(
  sel: LineSelection,
  lineId: string,
  extend: boolean,
): LineSelection {
  if (extend && sel.anchorId !== null) {
    return { anchorId: sel.anchorId, focusId: lineId };
  }
  return { anchorId: lineId, focusId: lineId };
}

/** Todo lo visible del terminal (`Ctrl`/`Cmd`+A). */
export function selectAll(lines: readonly LogLineVM[]): LineSelection {
  if (lines.length === 0) return EMPTY_LINE_SELECTION;
  return {
    anchorId: lines[0].id,
    focusId: lines[lines.length - 1].id,
  };
}
