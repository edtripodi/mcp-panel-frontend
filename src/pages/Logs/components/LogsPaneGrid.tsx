import type { ReactNode } from "react";
import type { LogsLayoutMode } from "../types/filters";
import { ResizeHandle } from "./ResizeHandle";

export interface LogsPaneGridProps {
  layout: LogsLayoutMode;
  /** Un nodo por terminal, ya rendeado por el workspace. */
  panes: ReactNode[];
  /** Terminal maximizado (id 1-based); 0 = ninguno. */
  zoom: number;
  /** Alturas relativas en `stack`. Se normalizan acá: la lista puede venir
   *  de localStorage con otra cantidad de terminales. */
  stackRows: number[];
  onStackRowsChange: (next: number[]) => void;
}

/** Alto mínimo de un terminal, en fracción del contenedor. Un terminal por
 *  debajo de ~88px (header 24 + 3 filas + status bar 20) no es un terminal,
 *  es una ranura. Como fracción depende del alto real, así que se clampea
 *  contra el mínimo relativo más chico que tiene sentido con 4 terminales. */
const MIN_ROW_FRACTION = 0.08;

/** Alto del rail al que se colapsa un terminal cuando otro está maximizado. */
const RAIL_PX = 24;

/** Layout de los terminales. En `stack` van uno arriba del otro con handles
 *  arrastrables entre medio; con uno maximizado, los demás se colapsan a un
 *  rail de 24px y los handles desaparecen (repartir el alto de algo que está
 *  maximizado no significa nada).
 *
 *  **Los handles son pistas del grid**, no elementos `absolute`: así no hay
 *  ningún voladizo negativo que un ancestro con `overflow` pueda recortar
 *  (trampa K del CLAUDE.md §12). */
export function LogsPaneGrid({
  layout, panes, zoom, stackRows, onStackRowsChange,
}: LogsPaneGridProps) {
  const count = panes.length;

  if (count === 1) {
    return <div className="flex-1 min-h-0 flex flex-col">{panes[0]}</div>;
  }

  const rows = normalizeRows(stackRows, count);

  // Maximizado: el elegido se queda con todo y el resto va a su rail.
  if (zoom > 0 && zoom <= count) {
    return (
      <div
        className="flex-1 min-h-0 grid"
        style={{
          gridTemplateRows: panes
            .map((_, index) => (index + 1 === zoom ? "1fr" : `${RAIL_PX}px`))
            .join(" "),
        }}
      >
        {panes.map((pane, index) => (
          <div key={index} className="min-h-0 flex flex-col overflow-hidden">
            {pane}
          </div>
        ))}
      </div>
    );
  }

  // `layout` todavía no bifurca: la vista en grilla llega en la fase 5c del
  // plan #2249 y hasta entonces el switch no se ofrece. Se apila.
  void layout;
  return (
    <div
      className="flex-1 min-h-0 grid"
      style={{
        gridTemplateRows: rows.map((r) => `${r}fr`).join(" 6px "),
      }}
    >
      {panes.map((pane, index) => (
        <PaneCell
          key={index}
          index={index}
          last={index === count - 1}
          rows={rows}
          onStackRowsChange={onStackRowsChange}
        >
          {pane}
        </PaneCell>
      ))}
    </div>
  );
}

interface PaneCellProps {
  index: number;
  last: boolean;
  rows: number[];
  onStackRowsChange: (next: number[]) => void;
  children: ReactNode;
}

/** Un terminal + el handle que lo separa del siguiente. Van juntos en el
 *  mismo fragmento para que el orden de las pistas del grid sea
 *  `pane handle pane handle pane` sin que el padre tenga que intercalarlos a
 *  mano. */
function PaneCell({
  index, last, rows, onStackRowsChange, children,
}: PaneCellProps) {
  // El handle mueve la FRONTERA entre dos filas: su valor es la fracción
  // acumulada hasta el final de esta fila, y el arrastre reparte sólo entre
  // este par — las demás filas no se mueven.
  const before = rows.slice(0, index).reduce((a, b) => a + b, 0);
  const pairSum = rows[index] + (rows[index + 1] ?? 0);

  const handleChange = (nextCumulative: number) => {
    const size = clamp(
      nextCumulative - before,
      MIN_ROW_FRACTION,
      pairSum - MIN_ROW_FRACTION,
    );
    const next = [...rows];
    next[index] = size;
    next[index + 1] = pairSum - size;
    onStackRowsChange(next);
  };

  return (
    <>
      <div className="min-h-0 flex flex-col">{children}</div>
      {!last && (
        <ResizeHandle
          orientation="horizontal"
          value={before + rows[index]}
          onChange={handleChange}
          min={before + MIN_ROW_FRACTION}
          max={before + pairSum - MIN_ROW_FRACTION}
          label={`Repartir el alto entre el terminal ${index + 1} y el ${index + 2}`}
        />
      )}
    </>
  );
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(Math.max(v, min), Math.max(min, max));
}

/** Las alturas guardadas pueden ser de otra cantidad de terminales (se abrió
 *  o se cerró uno desde la última vez): se completan o se recortan y se
 *  renormalizan para que sumen 1. */
export function normalizeRows(rows: number[], count: number): number[] {
  const base = rows.slice(0, count);
  while (base.length < count) base.push(1 / count);
  const total = base.reduce((a, b) => a + b, 0);
  if (!Number.isFinite(total) || total <= 0) {
    return Array.from({ length: count }, () => 1 / count);
  }
  return base.map((r) => r / total);
}
