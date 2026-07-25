import type { ReactNode } from "react";
import type { LogsLayoutMode } from "../types/filters";
import type { TerminalId } from "../types/terminal";
import { ResizeHandle } from "./ResizeHandle";

export interface LogsPaneGridEntry {
  id: TerminalId;
  node: ReactNode;
}

export interface LogsPaneGridProps {
  layout: LogsLayoutMode;
  /** Un entry por terminal, ya rendeado por el workspace. El order es
   *  posicional. */
  panes: readonly LogsPaneGridEntry[];
  /** Terminal visible en modo `tabs`. `null` ⇒ cae al primero. Ignorado en
   *  `grid` (todos visibles). */
  activeId?: TerminalId | null;
  /** Fracción del ancho de la columna izquierda en `grid`. */
  gridCol: number;
  onGridColChange: (next: number) => void;
  /** Fracción del alto de la fila de arriba en `grid`. */
  gridRow: number;
  onGridRowChange: (next: number) => void;
}

/** Mínimos de la grilla. Con dos pistas por eje: por debajo de un 15% no
 *  queda ni el encabezado del terminal (~320px de ancho / ~88px de alto en
 *  una pantalla típica). */
const MIN_GRID_FRACTION = 0.15;

/** Layout de los terminales:
 *
 *  - **`tabs`** (default): un terminal visible a la vez (el `activeId`); los
 *    demás quedan **montados** pero con `display: none` para preservar su
 *    estado interno. La tab bar la rendea el workspace, arriba.
 *  - **`grid`**: los visibles se reparten ancho **y** alto (2 lado a lado, 3
 *    con uno ancho abajo, 4 en 2x2).
 *
 *  **Los handles son pistas del grid**, no elementos `absolute`: así no hay
 *  ningún voladizo negativo que un ancestro con `overflow` pueda recortar
 *  (trampa K del CLAUDE.md §12). */
export function LogsPaneGrid({
  layout, panes, activeId,
  gridCol, onGridColChange, gridRow, onGridRowChange,
}: LogsPaneGridProps) {
  const count = panes.length;
  if (count === 0) return null;

  // Tabs: un solo terminal visible; los demás siguen MONTADOS con
  // `display: none` para preservar su estado interno (histórico cargado,
  // pausa, selección de líneas).
  if (layout === "tabs") {
    const active = activeId && panes.some((p) => p.id === activeId)
      ? activeId : panes[0].id;
    return (
      <div className="flex-1 min-h-0 relative">
        {panes.map((pane) => (
          <div
            key={pane.id}
            className="absolute inset-0 flex flex-col min-h-0 min-w-0"
            style={{ display: pane.id === active ? "flex" : "none" }}
          >
            {pane.node}
          </div>
        ))}
      </div>
    );
  }

  // Grid: siempre a través de `GridLayout`, incluso con un solo terminal (que
  // colapsa a una única celda sin handles). Bifurcar el árbol según `count`
  // hacía que al abrir un segundo terminal cambiara el chain de padres del
  // primero (`{pane.node}` colgaba de un `<div>` en count=1 y pasaba a colgar
  // de `<GridLayout>` en count>=2). Aunque `key={pane.id}` seguía siendo el
  // mismo, la key sólo reconcilia dentro de un mismo padre — con la ruta
  // cambiada, React desmontaba y remontaba `LogsTerminal` perdiendo todo el
  // `useState<ConsoleState>` interno: el corte de detach, la selección de
  // líneas, la pausa y el corte de "limpiar" se iban al toco.
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex-1 min-h-0 flex flex-col">
        <GridLayout
          panes={panes}
          col={gridCol}
          onColChange={onGridColChange}
          row={gridRow}
          onRowChange={onGridRowChange}
        />
      </div>
    </div>
  );
}

interface GridLayoutProps {
  panes: readonly LogsPaneGridEntry[];
  col: number;
  onColChange: (next: number) => void;
  row: number;
  onRowChange: (next: number) => void;
}

/** Ubicación de cada terminal en las pistas del grid. Las pistas impares son
 *  los terminales y las pares los separadores, así que un terminal que ocupa
 *  las dos columnas hace `span 3` — se lleva también la pista del handle.
 *
 *  1 → celda única (sin handles) · 2 → lado a lado · 3 → dos arriba y uno
 *  ancho abajo · 4 → 2x2. */
const GRID_CELLS: Record<number, ReadonlyArray<{ column: string; row: string }>> = {
  1: [
    { column: "1", row: "1" },
  ],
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

function GridLayout({
  panes, col, onColChange, row, onRowChange,
}: GridLayoutProps) {
  const count = panes.length;
  const cells = GRID_CELLS[count] ?? GRID_CELLS[4];
  // Con un solo terminal el grid es de una pista por eje: no hay handles y la
  // celda ocupa el 100%. Con 2+ aparece la pista de handle y la segunda
  // columna; con 3+ además la segunda fila. Mantener siempre el mismo
  // GridLayout como padre del `<div key={pane.id}>` evita que el terminal se
  // remonte al agregar otro (ver comentario en `LogsPaneGrid`).
  const twoCols = count >= 2;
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
        gridTemplateColumns: twoCols
          ? `minmax(0, ${col}fr) 6px minmax(0, ${1 - col}fr)`
          : "minmax(0, 1fr)",
        gridTemplateRows: twoRows
          ? `minmax(0, ${row}fr) 6px minmax(0, ${1 - row}fr)`
          : "minmax(0, 1fr)",
      }}
    >
      {panes.map((pane, index) => (
        <div
          key={pane.id}
          className="min-w-0 min-h-0 flex flex-col"
          style={{
            gridColumn: cells[index].column,
            gridRow: cells[index].row,
          }}
        >
          {pane.node}
        </div>
      ))}

      {/* Los handles van como hijos DIRECTOS del grid — cada uno con su
          pista — porque miden el contenedor con `parentElement`: envolverlos
          en un div les daría por referencia el wrapper y el arrastre saldría
          descalibrado. */}
      {twoCols && (
        <ResizeHandle
          orientation="vertical"
          cell={{ column: "2", row: "1" }}
          value={col}
          onChange={onColChange}
          min={MIN_GRID_FRACTION}
          max={1 - MIN_GRID_FRACTION}
          label="Repartir el ancho entre el terminal 1 y el 2"
        />
      )}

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
