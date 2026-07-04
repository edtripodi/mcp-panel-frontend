import type { MountEvent } from "../../../api/types";

// Constantes visuales del grafo. Exportadas para que MountGraph y
// MountHistoryPanel calculen alturas/anchos consistentes. Optimizado
// para densidad horizontal — el grafo ocupa lo mínimo indispensable.
export const ROW_HEIGHT = 44;
export const LANE_WIDTH = 10;
export const DOT_RADIUS = 2.5;
export const GRAPH_PADDING_LEFT = 4;
export const GRAPH_PADDING_RIGHT = 2;

const CANONICAL = "canonical";

export type EventDotKind = "solid" | "hollow" | "created" | "removed";

export interface RowLayout {
  eventId: number;
  event: MountEvent;
  /** Índice de la lane en la que vive el dot (0-based). */
  laneIndex: number;
  /** Y central del dot en pixels desde el top del canvas. */
  y: number;
  /** Si el label estaba "corriendo" el sandbox en el momento de este evento
   *  (dentro de un período claimed/granted → released/preempted/expired). */
  isActive: boolean;
  /** Categoría visual del dot. */
  dotKind: EventDotKind;
}

export interface SegmentLayout {
  laneIndex: number;
  y1: number;
  y2: number;
  /** Si todo el tramo entre y1 y y2 estuvo "corriendo" el label. */
  active: boolean;
}

export interface GraphLayout {
  /** Labels que aparecen como lane, en el orden en que se dibujan (canonical
   *  primero si existe; luego first-seen chronological). */
  lanes: string[];
  rows: RowLayout[];
  segments: SegmentLayout[];
  totalHeight: number;
  totalWidth: number;
}

const RETURN_TO_TRUNK_KINDS = new Set([
  "released", "preempted", "expired",
]);

/** Elige la lane (label) donde vive un evento (el dot).
 *  - Con `to_label` no-null → esa. Es el destino de la transición.
 *  - Release/preempt/expire con `to_label = null` → canonical (semántica de
 *    "vuelve al trunk"; el dot cae sobre canonical y la curva de transición
 *    va desde `from_label` hasta ahí, como un merge en git-graph).
 *  - Con `from_label` no-null (fallback) → el label que se libera.
 *  - Ambos null (típico de `renewed`) → última lane activa del walker;
 *    fallback a `canonical`. */
function chooseLane(e: MountEvent, previousActiveLane: string | null): string {
  if (e.to_label != null) return e.to_label;
  if (RETURN_TO_TRUNK_KINDS.has(e.kind)) return CANONICAL;
  if (e.from_label != null) return e.from_label;
  return previousActiveLane ?? CANONICAL;
}

/** Kinds que representan "abrir una rama desde el trunk": el dot cae en la
 *  rama pero conceptualmente el sandbox venía de canonical si `from_label`
 *  no está expuesto. */
const SPAWN_FROM_TRUNK_KINDS = new Set(["claimed", "granted"]);

/** Resuelve la transición efectiva (from → to) que hay que dibujar como
 *  curva. Extiende la detección con nacimiento/merge implícitos:
 *  - claim/grant con `from=null` → from = canonical (rama nace del trunk).
 *  - release/preempt/expire con `to=null` → to = canonical (rama cierra
 *    contra el trunk).
 *  Devuelve `null` si no hay transición semánticamente relevante o si los
 *  endpoints coinciden. */
export function effectiveTransition(
  e: MountEvent,
): { from: string; to: string } | null {
  let from = e.from_label;
  let to = e.to_label;
  if (
    SPAWN_FROM_TRUNK_KINDS.has(e.kind)
    && from == null && to != null && to !== CANONICAL
  ) {
    from = CANONICAL;
  }
  if (
    RETURN_TO_TRUNK_KINDS.has(e.kind)
    && to == null && from != null && from !== CANONICAL
  ) {
    to = CANONICAL;
  }
  if (from == null || to == null || from === to) return null;
  return { from, to };
}

function dotKindFor(kind: string): EventDotKind {
  if (kind === "queued") return "hollow";
  if (kind === "worktree_created") return "created";
  if (kind === "worktree_removed") return "removed";
  return "solid";
}

/** Toma eventos ordenados DESC por `at` (los eventos más recientes primero, tal
 *  como los sirve el BE) y devuelve un layout listo para renderear. Función
 *  pura: sin fetches ni side effects; testeable en aislamiento. */
export function computeGraphLayout(eventsDesc: MountEvent[]): GraphLayout {
  if (eventsDesc.length === 0) {
    return { lanes: [], rows: [], segments: [], totalHeight: 0, totalWidth: 0 };
  }

  // Para tracking del estado activo hay que caminar en orden cronológico.
  const eventsAsc = [...eventsDesc].reverse();

  // Paso 1 — elegir la lane de cada evento (walker chronológico).
  const laneByEventId = new Map<number, string>();
  let lastLane: string | null = null;
  for (const e of eventsAsc) {
    const lane = chooseLane(e, lastLane);
    laneByEventId.set(e.id, lane);
    if (
      e.kind === "granted" || e.kind === "claimed"
      || e.kind === "renewed"
    ) {
      lastLane = lane;
    }
    // released/expired/preempted vuelven a canonical o al queued anterior
    if (
      e.kind === "released" || e.kind === "expired" || e.kind === "preempted"
    ) {
      lastLane = e.to_label ?? CANONICAL;
    }
  }

  // Paso 2 — tracking del "active period" por lane, walker chronológico.
  const isActiveByEventId = new Map<number, boolean>();
  const activeByLane = new Map<string, boolean>();
  for (const e of eventsAsc) {
    const lane = laneByEventId.get(e.id)!;
    const wasActive = activeByLane.get(lane) ?? false;

    if (e.kind === "granted" || e.kind === "claimed") {
      // El evento mismo abre el período activo.
      isActiveByEventId.set(e.id, true);
      activeByLane.set(lane, true);
      continue;
    }
    if (
      e.kind === "released" || e.kind === "expired" || e.kind === "preempted"
    ) {
      // El evento mismo cierra el período — todavía es parte del "corriendo".
      isActiveByEventId.set(e.id, wasActive);
      activeByLane.set(lane, false);
      continue;
    }
    if (e.kind === "renewed") {
      // Se renueva mientras corre → hereda el estado actual.
      isActiveByEventId.set(e.id, wasActive);
      continue;
    }
    // queued / worktree_created / worktree_removed / desconocidos → no activo
    // por sí mismos.
    isActiveByEventId.set(e.id, wasActive);
  }

  // Paso 3 — orden de lanes: canonical primero (si aparece en cualquier lado),
  // después first-seen en orden cronológico. Incluímos TODOS los labels vistos
  // (from_label / to_label / chosen lane) para que las transiciones tengan
  // endpoints válidos en el layout.
  const allLabels = new Set<string>();
  for (const e of eventsAsc) {
    if (e.from_label != null) allLabels.add(e.from_label);
    if (e.to_label != null) allLabels.add(e.to_label);
    allLabels.add(laneByEventId.get(e.id)!);
  }
  const lanesOrdered: string[] = [];
  const seen = new Set<string>();
  if (allLabels.has(CANONICAL)) {
    lanesOrdered.push(CANONICAL);
    seen.add(CANONICAL);
  }
  for (const e of eventsAsc) {
    const candidates: (string | null)[] = [
      e.from_label,
      e.to_label,
      laneByEventId.get(e.id)!,
    ];
    for (const l of candidates) {
      if (l != null && !seen.has(l)) {
        lanesOrdered.push(l);
        seen.add(l);
      }
    }
  }
  const laneIndex = new Map<string, number>();
  lanesOrdered.forEach((l, i) => laneIndex.set(l, i));

  // Paso 4 — rows en el orden de display (DESC), con Y calculado.
  const rows: RowLayout[] = eventsDesc.map((e, i) => {
    const lane = laneByEventId.get(e.id)!;
    return {
      eventId: e.id,
      event: e,
      laneIndex: laneIndex.get(lane)!,
      y: i * ROW_HEIGHT + ROW_HEIGHT / 2,
      isActive: isActiveByEventId.get(e.id) ?? false,
      dotKind: dotKindFor(e.kind),
    };
  });

  // Paso 5 — segmentos entre rows consecutivos de la misma lane.
  const rowsByLane = new Map<number, RowLayout[]>();
  for (const r of rows) {
    if (!rowsByLane.has(r.laneIndex)) rowsByLane.set(r.laneIndex, []);
    rowsByLane.get(r.laneIndex)!.push(r);
  }

  const segments: SegmentLayout[] = [];
  for (const [li, laneRows] of rowsByLane) {
    // Ordeno por Y (asc) — top de la vista es más reciente, bottom es más viejo.
    const sorted = [...laneRows].sort((a, b) => a.y - b.y);
    for (let i = 0; i < sorted.length - 1; i++) {
      const a = sorted[i];
      const b = sorted[i + 1];
      // El tramo es "activo" cuando AMBOS extremos están en período activo.
      // Cualquier gap "muerto" (released → siguiente claimed) queda muted.
      segments.push({
        laneIndex: li,
        y1: a.y,
        y2: b.y,
        active: a.isActive && b.isActive,
      });
    }
  }

  const totalHeight = eventsDesc.length * ROW_HEIGHT;
  const totalWidth =
    GRAPH_PADDING_LEFT + lanesOrdered.length * LANE_WIDTH + GRAPH_PADDING_RIGHT;

  return {
    lanes: lanesOrdered,
    rows,
    segments,
    totalHeight,
    totalWidth,
  };
}

/** X central del dot de una lane. */
export function laneCenterX(laneIndex: number): number {
  return GRAPH_PADDING_LEFT + laneIndex * LANE_WIDTH + LANE_WIDTH / 2;
}

/** Info de rendering para UNA lane en UNA row. Los "half segments" se
 *  calculan pensando el row como un pedazo vertical:
 *    top → center (mitad superior)  |  center → bottom (mitad inferior). */
export interface PerLaneCell {
  isDot: boolean;
  dotKind?: EventDotKind;
  hasLineTop: boolean;
  hasLineBottom: boolean;
  topActive: boolean;
  bottomActive: boolean;
}

/** Info de una transición entre lanes en una row concreta (ej. sandbox pasó
 *  de `fix-A` a `fix-B`). Se dibuja como curva Bezier de fromLaneIndex al
 *  dot en toLaneIndex. */
export interface TransitionInfo {
  fromLaneIndex: number;
  toLaneIndex: number;
}

export interface PerRowSlice {
  eventId: number;
  cells: PerLaneCell[]; // longitud === layout.lanes.length
  /** Presente cuando el evento cambió el label operativo del sandbox
   *  (from_label != to_label, ambos no null). El row de abajo del layout
   *  recibe una extensión automática de hasLineTop en la fromLane para que
   *  la curva no aparezca "de la nada". */
  transition?: TransitionInfo;
}

/** Colapsa el `GraphLayout` a slices por-row para renderizar el grafo
 *  como una columna de tabla (una celda por evento, con líneas + dot +
 *  curva de transición cuando corresponda). */
export function computePerRowSlices(
  layout: GraphLayout,
): Map<number, PerRowSlice> {
  const { lanes, rows } = layout;
  // Índices de row (display order) por lane.
  const laneEventIdxs: number[][] = lanes.map(() => []);
  rows.forEach((r, i) => {
    laneEventIdxs[r.laneIndex].push(i);
  });

  const result = new Map<number, PerRowSlice>();

  // Pass 1 — cells base (líneas + dot) para cada row.
  rows.forEach((r, rowIdx) => {
    const cells: PerLaneCell[] = lanes.map((laneLabel, laneIdx) => {
      const eventHere = r.laneIndex === laneIdx;
      const isCanonical = laneLabel === CANONICAL;

      // Canonical se dibuja como TRUNK: siempre continuo top-to-bottom,
      // siempre activo. El dot aparece cuando el evento cae ahí; en el resto
      // de los rows, se muestra la línea vertical de fondo.
      if (isCanonical) {
        return {
          isDot: eventHere,
          dotKind: eventHere ? r.dotKind : undefined,
          hasLineTop: true,
          hasLineBottom: true,
          topActive: true,
          bottomActive: true,
        };
      }

      const indices = laneEventIdxs[laneIdx];

      // Vecinos: prev = último idx < rowIdx; next = primer idx > rowIdx.
      let prev: number | undefined;
      for (let i = indices.length - 1; i >= 0; i--) {
        if (indices[i] < rowIdx) { prev = indices[i]; break; }
      }
      let next: number | undefined;
      for (const i of indices) {
        if (i > rowIdx) { next = i; break; }
      }

      const hasAbove = prev !== undefined;
      const hasBelow = next !== undefined;

      return {
        isDot: eventHere,
        dotKind: eventHere ? r.dotKind : undefined,
        hasLineTop: eventHere ? hasAbove : (hasAbove && hasBelow),
        hasLineBottom: eventHere ? hasBelow : (hasAbove && hasBelow),
        // Todas las lanes no-canonical siempre sólidas — la info de período
        // activo vive en los dots (kind + color), no en la línea.
        topActive: true,
        bottomActive: true,
      };
    });
    result.set(r.eventId, { eventId: r.eventId, cells });
  });

  // Pass 2 — transiciones: detectar nacimientos (from=null en claim/grant),
  // merges (to=null en release/preempt/expire), y transiciones explícitas
  // (from ≠ to ambos no null). Suprimir la mitad inferior de la fromLane en
  // su row (excepto si fromLane es canonical — el trunk siempre continuo) y
  // extender la línea top de la fromLane en la row de abajo (bridge).
  rows.forEach((r, rowIdx) => {
    const ft = effectiveTransition(r.event);
    if (ft == null) return;
    const fromLaneIdx = lanes.indexOf(ft.from);
    if (fromLaneIdx === -1) return;

    const slice = result.get(r.eventId)!;
    slice.transition = {
      fromLaneIndex: fromLaneIdx,
      toLaneIndex: r.laneIndex,
    };
    // Canonical es trunk: no se rompe con la curva. Para el resto, la curva
    // reemplaza la mitad inferior de la fromLane en este row.
    if (ft.from !== CANONICAL) {
      slice.cells[fromLaneIdx].hasLineBottom = false;
    }

    // Bridge: la row del evento inmediato anterior (cronológicamente) en la
    // fromLane recibe la extensión top. No aplica para canonical (trunk ya
    // continuo por defecto).
    if (ft.from !== CANONICAL) {
      const belowRowIdx = laneEventIdxs[fromLaneIdx].find((i) => i > rowIdx);
      if (belowRowIdx !== undefined) {
        const belowSlice = result.get(rows[belowRowIdx].eventId)!;
        belowSlice.cells[fromLaneIdx].hasLineTop = true;
      }
    }
  });

  return result;
}
