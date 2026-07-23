import { useRef } from "react";

export interface ResizeHandleProps {
  /** Orientación del separador, no la del eje que mueve: uno `horizontal`
   *  separa dos bandas apiladas y se opera con ↑/↓. */
  orientation: "horizontal" | "vertical";
  /** Fracción (0-1) que se queda el lado de arriba / de la izquierda. */
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  /** Qué separa, en palabras. Va al `aria-label`. */
  label: string;
  /** Pista que ocupa dentro del grid del contenedor. Sólo hace falta cuando
   *  el grid tiene los dos ejes (la vista grilla): en una sola dimensión el
   *  orden del flujo ya lo ubica. Va como estilo propio y **no** en un div
   *  que lo envuelva, porque el handle mide el contenedor con
   *  `parentElement`. */
  cell?: { column: string; row: string };
}

/** Paso del teclado. 2% es lo bastante fino para encuadrar y lo bastante
 *  grueso para cruzar la pantalla sin mantener la tecla apretada. */
const STEP = 0.02;

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/** Separador arrastrable entre dos bandas. Sin librería: no hay ninguna de
 *  resize en el repo y no se agrega por 60 líneas.
 *
 *  Va como **celda del grid** del contenedor (una pista propia de 6px), no
 *  como elemento `absolute` con voladizo negativo: así no hay nada que
 *  recortar contra el padding box de un ancestro con `overflow` distinto de
 *  `visible` (trampa K del CLAUDE.md §12).
 *
 *  El arrastre usa `setPointerCapture`, así que los `pointermove` siguen
 *  llegando a este mismo nodo aunque el puntero se vaya afuera — no hay
 *  listener global que limpiar ni riesgo de fuga. */
export function ResizeHandle({
  orientation, value, onChange, min = 0.1, max = 0.9, label, cell,
}: ResizeHandleProps) {
  const isHorizontal = orientation === "horizontal";
  /** Origen y tamaño del contenedor, congelados al empezar el arrastre: el
   *  grid se re-layoutea en cada `pointermove` y medirlo ahí daría una
   *  referencia móvil. */
  const dragRef = useRef<{ origin: number; size: number } | null>(null);

  const emit = (next: number) => onChange(clamp(next, min, max));

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // El contenedor es el padre directo: el handle es una pista de su grid.
    const parent = e.currentTarget.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const size = isHorizontal ? rect.height : rect.width;
    if (size <= 0) return;
    dragRef.current = { origin: isHorizontal ? rect.top : rect.left, size };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const pos = isHorizontal ? e.clientY : e.clientX;
    emit((pos - drag.origin) / drag.size);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const back = isHorizontal ? "ArrowUp" : "ArrowLeft";
    const fwd = isHorizontal ? "ArrowDown" : "ArrowRight";
    if (e.key === back) emit(value - STEP);
    else if (e.key === fwd) emit(value + STEP);
    else if (e.key === "Home") emit(min);
    else if (e.key === "End") emit(max);
    else return;
    e.preventDefault();
  };

  return (
    <div
      role="separator"
      aria-orientation={orientation}
      aria-label={label}
      aria-valuenow={Math.round(value * 100)}
      aria-valuemin={Math.round(min * 100)}
      aria-valuemax={Math.round(max * 100)}
      tabIndex={0}
      style={cell ? { gridColumn: cell.column, gridRow: cell.row } : undefined}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onKeyDown={handleKeyDown}
      // `touch-none`: sin eso el browser se come el gesto con el scroll y en
      // touch el separador no se puede mover.
      className={`group touch-none bg-divider hover:bg-primary transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary ${
        isHorizontal ? "cursor-row-resize" : "cursor-col-resize"
      }`}
    >
      {/* Marca central: 6px de barra lisa no se leen como agarradera. */}
      <div
        className={`flex items-center justify-center h-full w-full ${
          isHorizontal ? "" : "flex-col"
        }`}
      >
        <span
          className={`bg-default-400 group-hover:bg-primary-foreground rounded-full ${
            isHorizontal ? "h-0.5 w-8" : "w-0.5 h-8"
          }`}
        />
      </div>
    </div>
  );
}
