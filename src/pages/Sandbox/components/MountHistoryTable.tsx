import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { useInfiniteQuery } from "@tanstack/react-query";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { mcp } from "../../../api/managementClient";
import {
  mountEventKindColor, mountEventKindLabel,
} from "../../../api/labels";
import type {
  LocalDev, MountEvent, MountHistoryResponse,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { DevName } from "../../../components/DevName";
import { TableColumnsMenu } from "../../../components/TableColumnsMenu";
import {
  getStoredVisibility, setStoredVisibility,
  type TableColumnSpec, type TableColumnVisibility,
} from "../../../lib/tableColumns";
import { colorForLabel } from "../utils/colorForLabel";
import {
  computeGraphLayout, computePerRowSlices, DOT_RADIUS,
  GRAPH_PADDING_LEFT, GRAPH_PADDING_RIGHT, LANE_WIDTH, ROW_HEIGHT,
  laneCenterX, type EventDotKind, type PerLaneCell, type PerRowSlice,
} from "../utils/graphLayout";

const STALE_MS = 5 * 60 * 1000;

// Paginación cursor keyset del BE (FR MCP #1869). `limit` por página; el
// server nos devuelve `next_cursor` (id del último evento) cuando hay más.
// `PRELOAD_ROWS`: buffer de rows antes del fondo para disparar el fetch de
// la siguiente página vía IntersectionObserver.
const PAGE_LIMIT = 50;
const PRELOAD_ROWS = 20;

const TABLE_CLASS_NAMES = {
  th: "text-left bg-default-100 text-default-700 font-semibold uppercase " +
      "text-xs tracking-wide first:rounded-l-md last:rounded-r-md " +
      "sticky z-30 top-[var(--history-tb-h,48px)]",
  td: "text-left py-0 align-middle",
  tr: "border-b border-default-200 last:border-b-0",
};

type MountHistoryColumnKey = "graph" | "kind" | "dev" | "labels" | "at";

const COLUMNS: ReadonlyArray<TableColumnSpec<MountHistoryColumnKey>> = [
  // Apagado por default: el grafo de lanes es la columna más ancha y la más
  // difícil de leer de un vistazo (era la principal queja de "el historial es
  // confuso"), y encima su ancho — `lanes × LANE_WIDTH` — era lo que metía
  // scroll horizontal en el drawer. Sigue disponible desde "Columnas" para
  // cuando querés ver la topología de flips.
  { key: "graph", label: "Grafo", defaultVisible: false },
  { key: "kind", label: "Evento", alwaysVisible: true },
  { key: "dev", label: "Dev" },
  { key: "labels", label: "Label" },
  { key: "at", label: "Cuándo", alwaysVisible: true },
];

/** Eventos de puro mantenimiento del lease. El auto-fixer renueva cada 1-2
 *  minutos, así que inundan el timeline: 45 de 50 filas dicen "Renovado · sin
 *  cambio de label" y tapan lo que importa (quién tomó el sandbox, qué
 *  worktree pasó a correr, qué se preemptó). Se ocultan por default y se
 *  muestran con un toggle. */
const NOISE_KINDS = new Set<string>(["renewed"]);

const TABLE_ID = "sandbox-mount-history-table";

export interface MountHistoryTableProps {
  serviceSlug: string;
  devsById: Map<number, LocalDev>;
}

export function MountHistoryTable(
  { serviceSlug, devsById }: MountHistoryTableProps,
) {
  const query = useInfiniteQuery({
    // Cache separado del `useQuery` plano que consume el mismo endpoint en
    // `MountRecentActivityBlock`: los shapes son incompatibles
    // (`InfiniteData<T>` vs `T`) y compartir queryKey rompe `hasNextPage`
    // con `undefined.pages.length` cuando el otro observer monta primero.
    queryKey: ["getMountHistoryInfinite", serviceSlug],
    initialPageParam: undefined as number | undefined,
    queryFn: async ({ pageParam }) => {
      const params: Record<string, string | number> = { limit: PAGE_LIMIT };
      if (pageParam != null) params.cursor = pageParam;
      return (
        await mcp.get<MountHistoryResponse>(
          `/api/management/services/${serviceSlug}/mount/history`,
          { params },
        )
      ).data;
    },
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    staleTime: STALE_MS,
    refetchOnMount: false,
  });

  const [columnVisibility, setColumnVisibility] = useState<
    TableColumnVisibility<MountHistoryColumnKey>
  >(() => getStoredVisibility(TABLE_ID, COLUMNS));

  useEffect(() => {
    setColumnVisibility(getStoredVisibility(TABLE_ID, COLUMNS));
  }, []);

  const handleColumnVisibilityChange = (
    next: TableColumnVisibility<MountHistoryColumnKey>,
  ) => {
    setColumnVisibility(next);
    setStoredVisibility(TABLE_ID, next);
  };

  const events = useMemo(() => {
    const pages = query.data?.pages ?? [];
    return pages.flatMap((p) => p.events);
  }, [query.data]);

  const [showNoise, setShowNoise] = useState(false);
  const visibleEvents = useMemo(
    () => (showNoise ? events : events.filter((e) => !NOISE_KINDS.has(e.kind))),
    [events, showNoise],
  );
  const hiddenCount = events.length - visibleEvents.length;

  // El grafo se computa sobre lo que se **muestra**: con el layout sacado de
  // `events` completos, las lanes dibujaban tramos de filas que no estaban en
  // pantalla y las líneas quedaban cortadas contra las filas visibles.
  const layout = useMemo(
    () => computeGraphLayout(visibleEvents),
    [visibleEvents],
  );
  const sliceMap = useMemo(() => computePerRowSlices(layout), [layout]);

  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // IntersectionObserver dispara `fetchNextPage` cuando el fondo se acerca.
  // `PRELOAD_ROWS` filas de margen para pedir la próxima página antes de que
  // el user llegue al borde.
  useEffect(() => {
    if (!query.hasNextPage || query.isFetchingNextPage) return;
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          query.fetchNextPage();
        }
      },
      { rootMargin: `0px 0px ${PRELOAD_ROWS * ROW_HEIGHT}px 0px` },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [query.hasNextPage, query.isFetchingNextPage, query.fetchNextPage]);

  // Hover en el chip de una lane → esa lane resalta en el grafo (dim al resto),
  // y además scrolleamos automáticamente hasta el primer row donde esa lane
  // aparece (centrado verticalmente si es posible).
  const [hoveredLane, setHoveredLane] = useState<string | null>(null);

  const firstEventIdByLane = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of layout.rows) {
      const lane = layout.lanes[r.laneIndex];
      if (!map.has(lane)) map.set(lane, r.eventId);
    }
    return map;
  }, [layout]);

  const handleHoverLane = (lane: string | null) => {
    setHoveredLane(lane);
    if (lane == null) return;
    const eventId = firstEventIdByLane.get(lane);
    if (eventId == null) return;
    const el = document.getElementById(`mount-hist-row-${eventId}-anchor`);
    if (!el) return;

    // Buscar el scroll container ancestor (tab body wrapper con overflow-y-auto).
    let scroller: HTMLElement | null = el.parentElement;
    while (scroller) {
      const overflowY = window.getComputedStyle(scroller).overflowY;
      if (overflowY === "auto" || overflowY === "scroll") break;
      scroller = scroller.parentElement;
    }
    if (!scroller) return;

    // Calculamos el scroll target manualmente en vez de `scrollIntoView`:
    // más confiable con containers anidados y con `scrollbar-hide`. Buscamos
    // que el row quede centrado verticalmente dentro del scroll port.
    const rect = el.getBoundingClientRect();
    const scRect = scroller.getBoundingClientRect();
    const rowMiddle = rect.top + rect.height / 2 - scRect.top;
    const portMiddle = scRect.height / 2;
    const delta = rowMiddle - portMiddle;
    scroller.scrollBy({ top: delta, behavior: "smooth" });
  };

  // Altura del toolbar sticky. Se usa como `top` de los <th> para que también
  // queden sticky sin overlap con el toolbar.
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const [toolbarHeight, setToolbarHeight] = useState<number>(48);
  useEffect(() => {
    const el = toolbarRef.current;
    if (!el) return;
    const measure = () => {
      // offsetHeight incluye padding + border; contentRect NO. Sin esto,
      // el <th> sticky se posiciona dentro del área visual del toolbar y
      // el texto del header se ve cortado.
      setToolbarHeight(el.offsetHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (query.isLoading) {
    return <Spinner size="sm" label="Cargando historial…" />;
  }
  if (query.error) return <ApiErrorMessage error={query.error} />;
  if (events.length === 0) {
    return (
      <p className="text-default-500 text-sm">
        Sin eventos registrados sobre este sandbox.
      </p>
    );
  }

  const visibleColumns = COLUMNS.filter(
    (c) => columnVisibility[c.key] !== false,
  );
  const graphColumnVisible = columnVisibility.graph !== false;
  const hasMore = query.hasNextPage ?? false;

  return (
    <div
      className="flex flex-col isolate bg-content1"
      style={
        { "--history-tb-h": `${toolbarHeight}px` } as React.CSSProperties
      }
    >
      {/* Toolbar sticky. Combinamos `bg-content1` class (theming HeroUI) +
          inline explícito con fallback HSL. `isolation: isolate` en el wrapper
          crea un stacking context propio; `bg-content1` en el wrapper cubre
          cualquier gap que la sticky no llegue a tapar.
          **Sin `-mx-6 px-6`**: ese negative margin venía de cuando la tabla
          vivía dentro de un `ModalBody` de HeroUI (extendía el fondo hasta los
          bordes por debajo del padding lateral). Hoy el único consumer es el
          drawer de `/infraestructura`, y ahí sobresalía 24px por lado —
          disparando la barra de scroll horizontal que hacía ilegible el
          historial. */}
      <div
        ref={toolbarRef}
        style={{
          backgroundColor: "hsl(var(--heroui-content1, 240 5% 10%))",
        }}
        className="bg-content1 sticky top-0 z-50 py-2 border-b border-divider flex items-center gap-3 flex-wrap"
      >
        <p className="text-xs text-default-500 flex-shrink-0">
          {visibleEvents.length} evento{visibleEvents.length === 1 ? "" : "s"}
          {hasMore && " · cargando más al scrollear"}
        </p>
        {(hiddenCount > 0 || showNoise) && (
          <button
            type="button"
            className="flex-shrink-0 text-xs text-primary underline underline-offset-2"
            aria-pressed={showNoise}
            onClick={() => setShowNoise((v) => !v)}
          >
            {showNoise
              ? "Ocultar renovaciones del lease"
              : `Mostrar ${hiddenCount} ${hiddenCount === 1 ? "renovación" : "renovaciones"} del lease`}
          </button>
        )}
        {graphColumnVisible && layout.lanes.length > 0 && (
          <LaneLegendCarousel
            lanes={layout.lanes}
            hoveredLane={hoveredLane}
            onHoverLane={handleHoverLane}
          />
        )}
        <div className="flex-shrink-0">
          <TableColumnsMenu
            columns={COLUMNS}
            value={columnVisibility}
            onChange={handleColumnVisibilityChange}
          />
        </div>
      </div>
      {/* Todo lo cargado eran renovaciones: sin esto la tabla quedaba vacía y
          sin explicación, y el toggle del toolbar parecía no hacer nada. */}
      {visibleEvents.length === 0 ? (
        <p className="py-6 text-center text-sm text-default-500">
          Los {events.length} eventos cargados son renovaciones del lease.
          Mostralas con el enlace de arriba.
        </p>
      ) : (
      <Table
        aria-label="Historial del mount"
        removeWrapper
        classNames={TABLE_CLASS_NAMES}
      >
        <TableHeader columns={visibleColumns}>
          {(col) => <TableColumn key={col.key}>{col.label}</TableColumn>}
        </TableHeader>
        {/* Rendering estático para asegurar que el cambio de `hoveredLane`
            en el padre haga re-render de todas las cells (con la API
            dinámica de items, la Collection interna del Table puede cachear
            las rows si el items array no cambió). */}
        <TableBody>
          {visibleEvents.map((e) => (
            <TableRow key={e.id}>
              {visibleColumns.map((col) => (
                <TableCell key={col.key}>
                  {renderCell(
                    e, col.key, devsById, layout.lanes,
                    sliceMap.get(e.id), hoveredLane,
                  )}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      )}
      {hasMore && (
        <div
          ref={sentinelRef}
          className="mt-2 py-2 text-center text-xs text-default-500"
        >
          {query.isFetchingNextPage
            ? "Cargando más eventos…"
            : `Scroll para cargar más (${visibleEvents.length} cargados)`}
        </div>
      )}
    </div>
  );
}

function renderCell(
  e: MountEvent,
  columnKey: MountHistoryColumnKey,
  devsById: Map<number, LocalDev>,
  lanes: string[],
  slice: PerRowSlice | undefined,
  hoveredLane: string | null,
) {
  switch (columnKey) {
    case "graph":
      return slice
        ? (
          <GraphColumnCell
            slice={slice}
            lanes={lanes}
            hoveredLane={hoveredLane}
          />
        )
        : null;
    case "kind":
      return (
        <span id={`mount-hist-row-${e.id}-anchor`} className="inline-block">
          <Chip size="sm" variant="flat" color={mountEventKindColor(e.kind)}>
            {mountEventKindLabel(e.kind)}
          </Chip>
        </span>
      );
    case "dev":
      return e.dev_id != null
        ? <DevName devId={e.dev_id} devsById={devsById} />
        : <span className="text-default-500 text-xs">Sistema</span>;
    case "labels":
      return <LabelTransition from={e.from_label} to={e.to_label} />;
    case "at":
      return (
        <span className="text-xs text-default-600">
          {formatDate(e.at)}
        </span>
      );
  }
}

interface GraphColumnCellProps {
  slice: PerRowSlice;
  lanes: string[];
  hoveredLane: string | null;
}

function GraphColumnCell(
  { slice, lanes, hoveredLane }: GraphColumnCellProps,
) {
  const width =
    GRAPH_PADDING_LEFT + lanes.length * LANE_WIDTH + GRAPH_PADDING_RIGHT;
  const height = ROW_HEIGHT;
  const midY = height / 2;

  const isDimmedLane = (lane: string): boolean =>
    hoveredLane != null && hoveredLane !== lane;
  const laneOpacity = (lane: string): number =>
    isDimmedLane(lane) ? 0.08 : 1;
  const laneStroke = (lane: string): number =>
    hoveredLane === lane ? 2.5 : 1.5;

  let transitionPath: string | null = null;
  let transitionColor: string | null = null;
  let transitionOpacity = 1;
  let transitionStroke = 1;
  if (slice.transition) {
    const xFrom = laneCenterX(slice.transition.fromLaneIndex);
    const xTo = laneCenterX(slice.transition.toLaneIndex);
    const c1y = height * 0.7;
    const c2y = midY + (height - midY) * 0.3;
    transitionPath =
      `M ${xFrom} ${height} C ${xFrom} ${c1y} ${xTo} ${c2y} ${xTo} ${midY}`;
    transitionColor = colorForLabel(lanes[slice.transition.toLaneIndex]);
    if (hoveredLane != null) {
      // Union de Regla B (pertenece al FROM) + Interpretación C (pertenece
      // a la rama no-canonical): la curva "pertenece" a hoveredLane si:
      //   (a) hoveredLane === fromLane (Regla B), o
      //   (b) hoveredLane === toLane y toLane no es canonical (C excluye
      //       al trunk como owner).
      // Resultado:
      //   - Fork canonical → fix-A: visible al hover canonical (B) y fix-A (C).
      //   - Merge fix-A → canonical: visible solo al hover fix-A (B). Al hover
      //     canonical no aparece porque canonical es TO y C lo excluye.
      const fromLane = lanes[slice.transition.fromLaneIndex];
      const toLane = lanes[slice.transition.toLaneIndex];
      const belongs =
        fromLane === hoveredLane
        || (toLane === hoveredLane && toLane !== "canonical");
      transitionOpacity = belongs ? 1 : 0.08;
      transitionStroke = belongs ? 1.75 : 1;
    }
  }

  return (
    <svg
      width={width}
      height={height}
      overflow="visible"
      style={{ display: "block", flexShrink: 0 }}
    >
      {slice.cells.map((cell, laneIdx) => {
        if (!cell.hasLineTop && !cell.hasLineBottom) return null;
        const x = laneCenterX(laneIdx);
        const lane = lanes[laneIdx];
        const color = colorForLabel(lane);
        const stroke = laneStroke(lane);
        return (
          <g key={`ln-${laneIdx}`} opacity={laneOpacity(lane)}>
            {cell.hasLineTop && (
              <line
                x1={x} y1={-1} x2={x} y2={midY}
                stroke={color}
                strokeWidth={stroke}
              />
            )}
            {cell.hasLineBottom && (
              <line
                x1={x} y1={midY} x2={x} y2={height + 1}
                stroke={color}
                strokeWidth={stroke}
              />
            )}
          </g>
        );
      })}
      {transitionPath && transitionColor && (
        <path
          d={transitionPath}
          fill="none"
          stroke={transitionColor}
          strokeWidth={transitionStroke}
          opacity={transitionOpacity}
        />
      )}
      {slice.cells.map((cell, laneIdx) => {
        if (!cell.isDot || !cell.dotKind) return null;
        const x = laneCenterX(laneIdx);
        const lane = lanes[laneIdx];
        return (
          <g key={`dot-${laneIdx}`} opacity={laneOpacity(lane)}>
            <EventDot
              x={x} y={midY}
              kind={cell.dotKind}
              color={colorForLabel(lane)}
              lane={lane}
            />
          </g>
        );
      })}
    </svg>
  );
}

interface EventDotProps {
  x: number;
  y: number;
  kind: EventDotKind;
  color: string;
  lane: string;
}

function EventDot({ x, y, kind, color, lane }: EventDotProps) {
  const tooltipTitle = `Lane: ${lane}`;

  if (kind === "created") {
    return (
      <AppTooltip variant="action" title={tooltipTitle} placement="right">
        <g>
          <circle cx={x} cy={y} r={DOT_RADIUS + 1.5} fill={color} opacity={0.2} />
          <circle cx={x} cy={y} r={DOT_RADIUS} fill={color} />
        </g>
      </AppTooltip>
    );
  }
  if (kind === "removed") {
    return (
      <AppTooltip variant="action" title={tooltipTitle} placement="right">
        <g>
          <circle cx={x} cy={y} r={DOT_RADIUS} fill={color} opacity={0.25} />
          <line
            x1={x - DOT_RADIUS} y1={y - DOT_RADIUS}
            x2={x + DOT_RADIUS} y2={y + DOT_RADIUS}
            stroke={color} strokeWidth={0.9}
          />
          <line
            x1={x + DOT_RADIUS} y1={y - DOT_RADIUS}
            x2={x - DOT_RADIUS} y2={y + DOT_RADIUS}
            stroke={color} strokeWidth={0.9}
          />
        </g>
      </AppTooltip>
    );
  }
  if (kind === "hollow") {
    return (
      <AppTooltip variant="action" title={tooltipTitle} placement="right">
        <circle
          cx={x} cy={y} r={DOT_RADIUS}
          fill="var(--heroui-content1, white)"
          stroke={color}
          strokeWidth={0.9}
        />
      </AppTooltip>
    );
  }
  return (
    <AppTooltip variant="action" title={tooltipTitle} placement="right">
      <circle cx={x} cy={y} r={DOT_RADIUS} fill={color} />
    </AppTooltip>
  );
}

interface LaneLegendCarouselProps {
  lanes: string[];
  hoveredLane: string | null;
  onHoverLane: (lane: string | null) => void;
}

/** Chips-legend con scroll horizontal invisible + flechas condicionales.
 *  Cada chip hoveredable resalta la lane correspondiente en el grafo. */
function LaneLegendCarousel(
  { lanes, hoveredLane, onHoverLane }: LaneLegendCarouselProps,
) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const updateFlags = () => {
    const el = scrollerRef.current;
    if (!el) {
      setCanLeft(false);
      setCanRight(false);
      return;
    }
    setCanLeft(el.scrollLeft > 2);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  };

  useEffect(() => {
    updateFlags();
    const el = scrollerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => updateFlags());
    observer.observe(el);
    return () => observer.disconnect();
  }, [lanes.length]);

  const scrollBy = (dir: 1 | -1) => {
    scrollerRef.current?.scrollBy({ left: dir * 200, behavior: "smooth" });
  };

  return (
    <div className="flex items-center gap-1 flex-1 min-w-0">
      <div className="w-5 flex-shrink-0 flex justify-center">
        {canLeft && (
          <button
            type="button"
            onClick={() => scrollBy(-1)}
            className="w-5 h-5 rounded flex items-center justify-center text-default-500 hover:bg-default-100"
            aria-label="Scroll a la izquierda"
          >
            <ChevronLeft size={14} />
          </button>
        )}
      </div>
      <div
        ref={scrollerRef}
        onScroll={updateFlags}
        className="scrollbar-hide flex items-center gap-2 overflow-x-auto flex-1 min-w-0"
      >
        {lanes.map((lane) => {
          const active = hoveredLane === lane;
          return (
            <button
              key={lane}
              type="button"
              onMouseEnter={() => onHoverLane(lane)}
              onMouseLeave={() => onHoverLane(null)}
              className={
                "inline-flex items-center gap-1.5 px-2 py-0.5 rounded border " +
                "text-xs whitespace-nowrap flex-shrink-0 transition-colors " +
                (active
                  ? "border-primary bg-primary-100 text-primary"
                  : "border-divider bg-content1 hover:bg-default-50")
              }
            >
              <span
                className="inline-block w-2 h-2 rounded-full flex-shrink-0"
                style={{ background: colorForLabel(lane) }}
              />
              <code>{lane}</code>
            </button>
          );
        })}
      </div>
      <div className="w-5 flex-shrink-0 flex justify-center">
        {canRight && (
          <button
            type="button"
            onClick={() => scrollBy(1)}
            className="w-5 h-5 rounded flex items-center justify-center text-default-500 hover:bg-default-100"
            aria-label="Scroll a la derecha"
          >
            <ChevronRight size={14} />
          </button>
        )}
      </div>
    </div>
  );
}

function LabelTransition({ from, to }: { from: string | null; to: string | null }) {
  if (from == null && to == null) {
    return <span className="text-default-500 text-xs">Sin cambio de label</span>;
  }
  if (from == null) {
    return <code className="text-xs">{to}</code>;
  }
  if (to == null) {
    return (
      <span className="inline-flex items-center gap-1 text-xs">
        <code>{from}</code>
        <ArrowRight size={12} className="text-default-400" />
        <span className="text-default-500">∅</span>
      </span>
    );
  }
  if (from === to) {
    return <code className="text-xs">{from}</code>;
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs">
      <code>{from}</code>
      <ArrowRight size={12} className="text-default-400" />
      <code>{to}</code>
    </span>
  );
}

function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString("es-AR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export type { PerLaneCell };
