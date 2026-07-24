import type { ReactNode } from "react";
import type { LogsLayoutMode } from "../types/filters";
import type { TerminalId } from "../types/terminal";
import { ResizeHandle } from "./ResizeHandle";

export interface LogsPaneGridEntry {
  id: TerminalId;
  minimized: boolean;
  node: ReactNode;
}

export interface LogsPaneGridProps {
  layout: LogsLayoutMode;
  /** Un entry por terminal, ya rendeado por el workspace. El order es
   *  posicional; los minimizados quedan reservados a un rail al pie. */
  panes: readonly LogsPaneGridEntry[];
  /** ID del terminal maximizado; `""` = ninguno. Precondición: no puede
   *  apuntar a un minimizado (el toggle de minimize del `paneState` sale del
   *  zoom cuando corresponde). */
  zoomedId: TerminalId | "";
  /** Alturas relativas en `stack`, en orden posicional **de los visibles**. Se
   *  normalizan acá: la lista puede venir de localStorage con otra cantidad. */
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

/** Alto del rail al que se colapsa un terminal (por zoom de otro o por
 *  minimizado propio). Coincide con la altura de la barra de ventana. */
const RAIL_PX = 24;

/** Layout de los terminales. Tres ejes ortogonales combinados:
 *
 *  - **Zoom** (un terminal se lleva `1fr`, todos los demás pasan a `RAIL_PX`).
 *  - **Minimizado propio** (`24px`, sin `ResizeHandle` porque repartir un
 *    rail no significa nada).
 *  - **Layout apilado / grilla** para los visibles no colapsados.
 *
 *  **Los handles son pistas del grid**, no elementos `absolute`: así no hay
 *  ningún voladizo negativo que un ancestro con `overflow` pueda recortar
 *  (trampa K del CLAUDE.md §12). */
export function LogsPaneGrid({
  layout, panes, zoomedId, stackRows, onStackRowsChange,
  gridCol, onGridColChange, gridRow, onGridRowChange,
}: LogsPaneGridProps) {
  const count = panes.length;

  if (count === 0) return null;

  if (count === 1) {
    // Un solo terminal: incluso minimizado ocupa el alto entero (no hay a
    // quién reservarle el espacio y esconderlo sería un rail mudo). El
    // `minimized` del pane hace que el nodo mismo mida 24px.
    return <div className="flex-1 min-h-0 flex flex-col">{panes[0].node}</div>;
  }

  // Zoom activo: el elegido `1fr`, todos los demás (visibles o minimizados)
  // van a rail — el zoom prevalece sobre el minimizado propio para no dejar
  // huecos raros. `paneState` garantiza que `zoomedId` no apunte a un
  // minimizado (al minimizarlo se sale del zoom).
  const zoomedIdx = zoomedId
    ? panes.findIndex((p) => p.id === zoomedId)
    : -1;
  if (zoomedIdx >= 0) {
    return (
      <div
        className="flex-1 min-h-0 grid"
        style={{
          gridTemplateRows: panes
            .map((_, index) => (index === zoomedIdx ? "1fr" : `${RAIL_PX}px`))
            .join(" "),
        }}
      >
        {panes.map((pane) => (
          <div key={pane.id} className="min-h-0 flex flex-col overflow-hidden">
            {pane.node}
          </div>
        ))}
      </div>
    );
  }

  // Sin zoom: dividimos entre visibles (comparten la pantalla) y minimizados
  // (rails al pie). El orden posicional se preserva dentro de cada grupo.
  const visible = panes.filter((p) => !p.minimized);
  const minimized = panes.filter((p) => p.minimized);

  if (visible.length === 0) {
    // Todos minimizados: pila de rails al pie, hueco arriba.
    return (
      <div className="flex-1 min-h-0 flex flex-col justify-end">
        {minimized.map((pane) => (
          <div key={pane.id} className="flex-shrink-0">{pane.node}</div>
        ))}
      </div>
    );
  }

  // Los minimizados se pintan siempre después de los visibles como una fila
  // (o pila) al pie del contenedor. Van sin ResizeHandle intermedio: son
  // rails, no áreas que se puedan repartir.
  const minimizedRail = minimized.length > 0 && (
    <div className="flex-shrink-0 flex flex-col">
      {minimized.map((pane) => (
        <div key={pane.id} className="flex-shrink-0">{pane.node}</div>
      ))}
    </div>
  );

  if (layout === "grid" && visible.length > 1) {
    return (
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="flex-1 min-h-0 flex flex-col">
          <GridLayout
            panes={visible}
            col={gridCol}
            onColChange={onGridColChange}
            row={gridRow}
            onRowChange={onGridRowChange}
          />
        </div>
        {minimizedRail}
      </div>
    );
  }

  // Un solo visible + minimizados: no hay handle intermedio, el visible ocupa
  // todo lo que sobre.
  if (visible.length === 1) {
    return (
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="flex-1 min-h-0 flex flex-col">{visible[0].node}</div>
        {minimizedRail}
      </div>
    );
  }

  // Apilado con varios visibles + eventuales minimizados abajo.
  const rows = normalizeRows(stackRows, visible.length);

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div
        className="flex-1 min-h-0 grid"
        style={{
          gridTemplateRows: rows.map((r) => `minmax(0, ${r}fr)`).join(" 6px "),
        }}
      >
        {visible.map((pane, index) => (
          <PaneCell
            key={pane.id}
            index={index}
            last={index === visible.length - 1}
            rows={rows}
            onStackRowsChange={onStackRowsChange}
          >
            {pane.node}
          </PaneCell>
        ))}
      </div>
      {minimizedRail}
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

/** Vista en grilla: los terminales visibles se reparten ancho **y** alto. La
 *  cantidad de celdas se **deriva de `panes.length`** (los minimizados
 *  quedaron fuera, arriba); con 4 terminales y 1 minimizado la grilla
 *  efectiva es la de 3.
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
 *  o se cerró uno desde la última vez, o algunos están minimizados): se
 *  completan o se recortan y se renormalizan para que sumen 1. */
export function normalizeRows(rows: number[], count: number): number[] {
  const base = rows.slice(0, count);
  while (base.length < count) base.push(1 / count);
  const total = base.reduce((a, b) => a + b, 0);
  if (!Number.isFinite(total) || total <= 0) {
    return Array.from({ length: count }, () => 1 / count);
  }
  return base.map((r) => r / total);
}
