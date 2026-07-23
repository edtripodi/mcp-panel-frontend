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
  /** Fracción del ancho de la columna izquierda en `grid`. */
  gridCol: number;
  onGridColChange: (next: number) => void;
  /** Fracción del alto de la fila de arriba en `grid`. */
  gridRow: number;
  onGridRowChange: (next: number) => void;
}

/** Alto mínimo de un terminal, en fracción del contenedor. Un terminal por
 *  debajo de ~88px (header 24 + 3 filas + status bar 20) no es un terminal,
 *  es una ranura. Como fracción depende del alto real, así que se clampea
 *  contra el mínimo relativo más chico que tiene sentido con 4 terminales. */
const MIN_ROW_FRACTION = 0.08;

/** Mínimos de la grilla. Con dos pistas por eje no hace falta el margen fino
 *  del apilado: por debajo de un 15% no queda ni el encabezado del terminal
 *  (~320px de ancho / ~88px de alto en una pantalla típica). */
const MIN_GRID_FRACTION = 0.15;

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
  gridCol, onGridColChange, gridRow, onGridRowChange,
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

  if (layout === "grid") {
    return (
      <GridLayout
        panes={panes}
        col={gridCol}
        onColChange={onGridColChange}
        row={gridRow}
        onRowChange={onGridRowChange}
      />
    );
  }

  return (
    <div
      className="flex-1 min-h-0 grid"
      style={{
        gridTemplateRows: rows.map((r) => `minmax(0, ${r}fr)`).join(" 6px "),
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

interface GridLayoutProps {
  panes: ReactNode[];
  col: number;
  onColChange: (next: number) => void;
  row: number;
  onRowChange: (next: number) => void;
}

/** Ubicación de cada terminal en las pistas del grid. Las pistas impares son
 *  los terminales y las pares los separadores, así que un terminal que ocupa
 *  las dos columnas hace `span 3` — se lleva también la pista del handle.
 *
 *  2 → lado a lado · 3 → dos arriba y uno ancho abajo · 4 → 2x2. */
const GRID_CELLS: Record<number, ReadonlyArray<{ column: string; row: string }>> = {
  2: [
    { column: "1", row: "1" },
    { column: "3", row: "1" },
  ],
  3: [
    { column: "1", row: "1" },
    { column: "3", row: "1" },
    { column: "1 / span 3", row: "3" },
  ],
  4: [
    { column: "1", row: "1" },
    { column: "3", row: "1" },
    { column: "1", row: "3" },
    { column: "3", row: "3" },
  ],
};

/** Vista en grilla: los terminales se reparten ancho **y** alto.
 *
 *  Con 4 hay **dos** separadores verticales (uno por fila) en vez de uno solo
 *  que cruce la grilla entera: cruzarse con el horizontal los dejaría
 *  superpuestos en el centro, peleándose el hit-testing y el foco. Los dos
 *  escriben la misma fracción, así que las columnas siguen alineadas. */
function GridLayout({
  panes, col, onColChange, row, onRowChange,
}: GridLayoutProps) {
  const count = panes.length;
  const cells = GRID_CELLS[count] ?? GRID_CELLS[4];
  const twoRows = count >= 3;

  return (
    <div
      className="flex-1 min-h-0 grid"
      // `minmax(0, …)` y no `Xfr` a secas: el mínimo automático de una pista
      // es su `min-content`, así que la fila de columnas de ancho fijo del
      // feed y la barra de acciones del encabezado ensanchaban la celda por
      // encima de su fracción y el segundo terminal se derramaba fuera de la
      // Card.
      style={{
        gridTemplateColumns: `minmax(0, ${col}fr) 6px minmax(0, ${1 - col}fr)`,
        gridTemplateRows: twoRows
          ? `minmax(0, ${row}fr) 6px minmax(0, ${1 - row}fr)`
          : "minmax(0, 1fr)",
      }}
    >
      {panes.map((pane, index) => (
        <div
          key={index}
          className="min-w-0 min-h-0 flex flex-col"
          style={{
            gridColumn: cells[index].column,
            gridRow: cells[index].row,
          }}
        >
          {pane}
        </div>
      ))}

      {/* Los handles van como hijos DIRECTOS del grid — cada uno con su
          pista — porque miden el contenedor con `parentElement`: envolverlos
          en un div les daría por referencia el wrapper y el arrastre saldría
          descalibrado. */}
      <ResizeHandle
        orientation="vertical"
        cell={{ column: "2", row: "1" }}
        value={col}
        onChange={onColChange}
        min={MIN_GRID_FRACTION}
        max={1 - MIN_GRID_FRACTION}
        label="Repartir el ancho entre el terminal 1 y el 2"
      />

      {twoRows && (
        <ResizeHandle
          orientation="horizontal"
          cell={{ column: "1 / span 3", row: "2" }}
          value={row}
          onChange={onRowChange}
          min={MIN_GRID_FRACTION}
          max={1 - MIN_GRID_FRACTION}
          label="Repartir el alto entre la fila de arriba y la de abajo"
        />
      )}

      {count === 4 && (
        <ResizeHandle
          orientation="vertical"
          cell={{ column: "2", row: "3" }}
          value={col}
          onChange={onColChange}
          min={MIN_GRID_FRACTION}
          max={1 - MIN_GRID_FRACTION}
          label="Repartir el ancho entre el terminal 3 y el 4"
        />
      )}
    </div>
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
