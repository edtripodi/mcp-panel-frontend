import { ArrowDown } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TableColumnVisibility } from "../../../lib/tableColumns";
import type { LogFeedItem, LogLineVM } from "../types/logLine";
import { formatLogDay, formatLogTimeParts } from "../utils/formatLogTime";
import { levelMeta } from "../utils/levelMeta";
import {
  columnsForWidth,
  logColumnWidth,
  LOG_COLUMNS,
  LOG_COLUMN_HEADER,
  type LogColumnKey,
} from "../utils/logColumns";
import {
  DEFAULT_FEED_ZOOM, feedZoomSpec,
  type FeedZoomSpec, type LogsFeedZoom,
} from "../utils/feedZoom";
import { sourceColor } from "../utils/sourceColor";

/** Banda del split a la que pertenece un `LogsFeed`. Con el feed sin partir
 *  el valor es `single`; el dueño de la selección la interpreta como si fuera
 *  una sola región y no aplica el corte cross-región. */
export type FeedRegion = "single" | "static" | "live";

export interface LogsFeedProps {
  items: LogFeedItem[];
  /** Envolver mensajes largos en varias líneas. Apaga el windowing. */
  wrap: boolean;
  /** Pegar el scroll al final cuando entran líneas nuevas. */
  follow: boolean;
  /** El feed se engancha y desengancha solo según dónde esté el scroll: el
   *  toggle de la toolbar y el gesto del usuario escriben el mismo estado. */
  onFollowChange?: (follow: boolean) => void;
  /** Cuántas líneas entraron desde que el feed se soltó — el badge del FAB.
   *  Lo sabe el dueño del corte (`detachedAt`), no el feed: con el detach la
   *  lista de acá queda **congelada** y no crece, así que contarlo adentro
   *  daría siempre cero. */
  pendingCount?: number;
  /** Qué columnas pinta la fila. `msg` siempre entra. */
  columns: TableColumnVisibility<LogColumnKey>;
  isLoading: boolean;
  emptyLabel: string;
  /** Click simple ancla la selección; `extend` (Shift+click) mueve el otro
   *  extremo del rango. El feed no conoce la geometría del split, así que le
   *  pasa al dueño quién disparó el evento (`region`) para que decida si el
   *  rango puede cruzar bandas. */
  onSelectLine?: (line: LogLineVM, extend: boolean, region: FeedRegion) => void;
  /** En qué banda vive ESTE feed dentro del split. `single` = no hay split. */
  region?: FeedRegion;
  /** Ids del rango seleccionado, **derivados en render** por el dueño de la
   *  selección — el feed no guarda nada. */
  selectedIds?: ReadonlySet<string>;
  /** Tamaño de la letra del feed. Arrastra el alto de fila y el ancho de las
   *  columnas fijas — los tres van juntos o el windowing se rompe. */
  zoom?: LogsFeedZoom;
  /** `service/component` resaltado. Estado local del contenedor del feed —
   *  sin Context: sólo las filas reaccionan, ni el árbol ni los contadores. */
  hoveredSource?: string | null;
  onHoverSource?: (source: string | null) => void;
}

const OVERSCAN = 24;
/** Con `wrap` las filas miden distinto y el windowing no aplica; se rendea
 *  la cola del buffer, que es lo que se está mirando. */
const WRAP_TAIL = 600;
/** Distancia al fondo que todavía cuenta como "estoy en el final". El chat
 *  usa 100px (`SCROLL_BOTTOM_THRESHOLD_PX`), pero acá las filas miden 20px:
 *  con ese umbral, subir cuatro líneas seguiría contando como pegado al
 *  fondo y el flush siguiente te devolvería al final — justo lo que hay que
 *  evitar. Una fila de margen alcanza para absorber el scroll fraccionario. */
const STICK_EPS = 24;

/** Viewport del feed con windowing propio (sin `react-window`: el panel no
 *  suma dependencias). Sólo se montan las filas visibles + overscan.
 *
 *  El offset del window se aplica con `padding`, **no** con `transform`: un
 *  ancestro transformado crea un containing block y rompe el `position:
 *  sticky` del separador de día. */
export function LogsFeed({
  items, wrap, follow, onFollowChange, pendingCount = 0, columns, isLoading,
  emptyLabel, zoom = DEFAULT_FEED_ZOOM, onSelectLine, selectedIds,
  hoveredSource = null, onHoverSource, region = "single",
}: LogsFeedProps) {
  const zoomSpec = feedZoomSpec(zoom);
  const ROW_H = zoomSpec.rowH;
  const scrollRef = useRef<HTMLDivElement | null>(null);
  // El ancho arranca en un valor amplio a propósito: hasta que el
  // `ResizeObserver` mide, es preferible mostrar de más que dibujar el primer
  // frame con las columnas apagadas y que aparezcan de golpe.
  const [viewport, setViewport] = useState({ top: 0, height: 480, width: 1024 });
  const [atBottom, setAtBottom] = useState(true);
  /** Instante del último gesto del usuario sobre el scroller. El auto-flip de
   *  `follow` sólo lo respeta si hubo una gesture reciente: sin este guard,
   *  un `scrollTop` clampeado por el browser (cambia `items.length` y la vista
   *  se acorta cuando abrís otra terminal) contaba como "el usuario volvió al
   *  fondo" y el terminal saltaba al final. */
  const userScrollAtRef = useRef(0);
  const markUserScroll = () => {
    userScrollAtRef.current =
      typeof performance !== "undefined" ? performance.now() : Date.now();
  };
  const isRecentUserScroll = () => {
    const now =
      typeof performance !== "undefined" ? performance.now() : Date.now();
    return now - userScrollAtRef.current < 500;
  };

  // Qué columnas entran en ESTE terminal. Derivado en render del ancho
  // medido: con la grilla de cuatro, una celda de 660px no puede pagar la
  // fecha y el logger. Ver `columnsForWidth`.
  const visibleColumns = useMemo(
    () => columnsForWidth(columns, viewport.width),
    [columns, viewport.width],
  );
  const isCol = (key: LogColumnKey) => visibleColumns[key] !== false;

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () =>
      setViewport((prev) => ({
        ...prev,
        height: el.clientHeight,
        width: el.clientWidth,
      }));
    // Medición imperativa ANTES de observar: en una pestaña oculta (`/logs`
    // abierta en segundo plano con Ctrl+click) el navegador no entrega
    // notificaciones del `ResizeObserver`, ni siquiera la inicial, y el feed
    // se quedaba con las medidas por defecto — windowing de un viewport que
    // no existe y columnas que no entran. Mismo patrón que `LogsSplitFeed`.
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const syncAtBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return true;
    const bottom =
      el.scrollHeight - el.scrollTop - el.clientHeight <= STICK_EPS;
    setAtBottom(bottom);
    return bottom;
  }, []);

  // Auto-scroll al final. Efecto sobre el DOM, no sincronización de estado:
  // depende del largo de la lista y del flag, nada más. Con `follow` apagado
  // no toca el scroll — leer hacia arriba no lo puede interrumpir el flush
  // de las líneas que siguen entrando.
  useEffect(() => {
    if (!follow) return;
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [follow, items.length]);

  // Agregar contenido abajo no dispara `scroll`: sin esto, el estado de
  // "estoy en el fondo" quedaría viejo y el FAB no aparecería con el feed
  // desenganchado y quieto.
  useEffect(() => {
    syncAtBottom();
  }, [items.length, syncAtBottom]);

  // El desenganche es un gesto, no un botón: scrollear hacia arriba apaga el
  // follow y volver al fondo lo vuelve a prender. Pero flipear `follow` mira
  // primero si hubo una gesture del usuario reciente — un `scrollTop`
  // clampeado por un cambio de `items.length` (o por un resize de la Card al
  // abrir otra terminal) también dispara `scroll`, y sin este guard el
  // terminal saltaba al final por su cuenta.
  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    setViewport({
      top: el.scrollTop,
      height: el.clientHeight,
      width: el.clientWidth,
    });
    const bottom = syncAtBottom();
    if (!isRecentUserScroll()) return;
    if (follow && !bottom) onFollowChange?.(false);
    else if (!follow && bottom) onFollowChange?.(true);
  };

  const jumpToBottom = () => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
    onFollowChange?.(true);
  };

  const tail = wrap ? items.slice(-WRAP_TAIL) : items;
  const hiddenByTail = wrap ? items.length - tail.length : 0;

  const start = wrap
    ? 0
    : Math.max(0, Math.floor(viewport.top / ROW_H) - OVERSCAN);
  const end = wrap
    ? tail.length
    : Math.min(
        items.length,
        Math.ceil((viewport.top + viewport.height) / ROW_H) + OVERSCAN,
      );
  const windowed = tail.slice(start, end);

  // El separador de día se pega al top mientras se miran logs de esa fecha.
  // Con windowing el divider real puede haber quedado fuera de la ventana
  // montada, así que se inyecta uno sintético al principio y se descuenta su
  // alto del padding para no correr la cuenta del scroll.
  const firstWindowed = windowed[0];
  const needsSyntheticDay =
    !wrap &&
    start > 0 &&
    !(firstWindowed?.kind === "divider" && firstWindowed.tone === "day");
  const syntheticDay = needsSyntheticDay ? dayAtIndex(items, start) : null;

  const padTop = wrap
    ? undefined
    : Math.max(0, (start - (syntheticDay ? 1 : 0)) * ROW_H);
  const padBottom = wrap ? undefined : Math.max(0, (items.length - end) * ROW_H);

  return (
    <div className="flex-1 min-h-0 min-w-0 flex flex-col">
      {/* El `border-l-2` transparente compensa el que llevan las filas para
          marcar el vivo: sin él, los rótulos quedan 2px corridos. */}
      <div className="flex-shrink-0 flex items-center gap-2 px-2 py-1 border-l-2 border-l-transparent bg-default-100 border-b border-b-divider text-[10px] uppercase tracking-wide text-default-500 font-mono">
        {LOG_COLUMNS.filter((c) => isCol(c.key)).map((c) => (
          <span
            key={c.key}
            className={c.key === "msg" ? "flex-1 min-w-0" : "shrink-0"}
            style={
              c.key === "msg"
                ? undefined
                : {
                    width: logColumnWidth(
                      c.key as Exclude<LogColumnKey, "msg">,
                      zoomSpec.scale,
                    ),
                  }
            }
          >
            {LOG_COLUMN_HEADER[c.key]}
          </span>
        ))}
      </div>

      <div className="relative flex-1 min-h-0 min-w-0 flex flex-col">
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          onWheel={markUserScroll}
          onTouchMove={markUserScroll}
          onPointerDown={markUserScroll}
          onKeyDown={(e) => {
            // Sólo teclas que mueven el scroll: sin este filtro cualquier
            // typing en un input embebido marcaría "gesture", y el flip
            // volvería a activarse cuando no corresponde.
            if (
              e.key === "PageDown" ||
              e.key === "PageUp" ||
              e.key === "ArrowDown" ||
              e.key === "ArrowUp" ||
              e.key === "Home" ||
              e.key === "End" ||
              e.key === " "
            ) {
              markUserScroll();
            }
          }}
          onMouseLeave={() => onHoverSource?.(null)}
          className="flex-1 min-h-0 overflow-auto bg-content1"
          role="log"
          aria-live="off"
          aria-label="Feed de logs"
        >
          {isLoading && items.length === 0 && (
            <p className="p-4 text-sm text-default-500">Buscando logs…</p>
          )}

          {!isLoading && items.length === 0 && (
            <p className="p-4 text-sm text-default-500">{emptyLabel}</p>
          )}

          {hiddenByTail > 0 && (
            <p className="px-2 py-1 text-[10px] text-default-500">
              {hiddenByTail} líneas más arriba del buffer no se muestran con el
              wrap activado — desactivalo para recorrerlas todas.
            </p>
          )}

          {items.length > 0 && (
            <div style={{ paddingTop: padTop, paddingBottom: padBottom }}>
              {syntheticDay && (
                <DayDivider label={syntheticDay} wrap={wrap} rowH={ROW_H} />
              )}
              {windowed.map((item) => (
                <FeedRow
                  key={item.id}
                  item={item}
                  wrap={wrap}
                  zoom={zoomSpec}
                  columns={visibleColumns}
                  isSelected={
                    item.kind === "line" && (selectedIds?.has(item.id) ?? false)
                  }
                  hoveredSource={hoveredSource}
                  onSelectLine={onSelectLine}
                  onHoverSource={onHoverSource}
                  region={region}
                />
              ))}
            </div>
          )}
        </div>

        {/* Calcado del `ScrollToBottomFab` del chat: mismo gesto, misma
            posición, mismo badge de pendientes. Va afuera del scroller, así
            que gana por orden de árbol contra el `sticky z-10` del divider
            de día sin tener que subirle el z-index. */}
        {!follow && !atBottom && items.length > 0 && (
          <button
            type="button"
            aria-label="Bajar al final del feed"
            onClick={jumpToBottom}
            className="absolute bottom-4 right-4 z-10 flex items-center justify-center w-10 h-10 rounded-full bg-content1 hover:bg-default-100 text-default-700 shadow-md border border-divider transition-all outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ArrowDown className="w-5 h-5" />
            {pendingCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 flex items-center justify-center rounded-full text-[11px] font-semibold bg-primary text-primary-foreground">
                {pendingCount > 99 ? "99+" : pendingCount}
              </span>
            )}
          </button>
        )}
      </div>
    </div>
  );
}

/** Fecha (en ART) de la línea más cercana hacia arriba desde `idx`. */
function dayAtIndex(items: LogFeedItem[], idx: number): string | null {
  for (let i = Math.min(idx, items.length - 1); i >= 0; i -= 1) {
    const item = items[i];
    if (item.kind === "line") return formatLogDay(item.line.ts);
    if (item.kind === "divider" && item.tone === "day") return item.label;
  }
  return null;
}

interface DayDividerProps {
  label: string;
  wrap: boolean;
  rowH: number;
}

/** Separador de día. `sticky top-0` con superficie opaca: queda anclado
 *  mientras se recorren logs de esa fecha y la siguiente lo empuja. */
function DayDivider({ label, wrap, rowH }: DayDividerProps) {
  return (
    <div
      style={wrap ? undefined : { height: rowH }}
      className="sticky top-0 z-10 flex items-center gap-2 px-2 overflow-hidden bg-content1 text-[10px] uppercase tracking-wide text-default-600"
    >
      <span className="flex-1 border-t border-divider" />
      <span className="shrink-0 font-semibold tabular-nums">{label}</span>
      <span className="flex-1 border-t border-divider" />
    </div>
  );
}

interface FeedRowProps {
  item: LogFeedItem;
  wrap: boolean;
  zoom: FeedZoomSpec;
  columns: TableColumnVisibility<LogColumnKey>;
  isSelected: boolean;
  hoveredSource: string | null;
  onSelectLine?: (line: LogLineVM, extend: boolean, region: FeedRegion) => void;
  onHoverSource?: (source: string | null) => void;
  region: FeedRegion;
}

function FeedRow({
  item, wrap, zoom, columns, isSelected, hoveredSource, onSelectLine,
  onHoverSource, region,
}: FeedRowProps) {
  const ROW_H = zoom.rowH;
  const cell = (key: Exclude<LogColumnKey, "msg">) => ({
    width: logColumnWidth(key, zoom.scale),
  });

  if (item.kind === "divider") {
    if (item.tone === "day") {
      return <DayDivider label={item.label} wrap={wrap} rowH={ROW_H} />;
    }
    return (
      <div
        style={wrap ? undefined : { height: ROW_H }}
        className="flex items-center gap-2 px-2 overflow-hidden text-[10px] uppercase tracking-wide text-primary"
      >
        <span className="flex-1 border-t border-primary" />
        <span className="shrink-0 truncate">{item.label}</span>
        <span className="flex-1 border-t border-primary" />
      </div>
    );
  }

  if (item.kind === "lag") {
    return (
      <div
        style={wrap ? undefined : { height: ROW_H }}
        className="flex items-center gap-2 px-2 overflow-hidden bg-warning-50 text-warning text-[11px]"
      >
        <span className="truncate">
          Se descartaron eventos de {item.topic} por backpressure — faltan
          líneas en este tramo.
        </span>
      </div>
    );
  }

  const line = item.line;
  const meta = levelMeta(line.level);
  const isLive = line.origin === "live";
  const clickable = Boolean(onSelectLine);
  const sourceKey = `${line.service}/${line.component}`;
  const isHoveredSource = hoveredSource === sourceKey;
  const ts = formatLogTimeParts(line.ts);
  const isCol = (key: LogColumnKey) => columns[key] !== false;

  return (
    <div
      style={wrap ? undefined : { height: ROW_H }}
      onMouseEnter={() => onHoverSource?.(sourceKey)}
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      aria-pressed={clickable ? isSelected : undefined}
      aria-label={
        clickable
          ? `Seleccionar la línea de ${line.service} de las ${ts.time}`
          : undefined
      }
      onClick={
        clickable
          ? (e) => {
              // Un arrastre de selección nativa del browser termina en un
              // `click`: sin esto, soltar el mouse se llevaría puesta la
              // selección de texto que el usuario acaba de hacer. Por eso
              // tampoco se pone `select-none` en la fila.
              //
              // **Con `Shift` el guard no aplica**: el browser extiende la
              // selección de texto desde el click anterior, así que
              // `getSelection()` NUNCA está vacío y el rango por filas no se
              // podía extender nunca. Con `Shift` la intención es explícita —
              // se limpia el texto marcado y se extiende el rango.
              if (e.shiftKey) {
                window.getSelection()?.removeAllRanges();
              } else if (window.getSelection()?.toString()) {
                return;
              }
              onSelectLine?.(line, e.shiftKey, region);
            }
          : undefined
      }
      onKeyDown={
        clickable
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelectLine?.(line, e.shiftKey, region);
              }
            }
          : undefined
      }
      className={`flex gap-2 px-2 font-mono ${zoom.text} outline-none ${
        // Sin `overflow-hidden` el contenido de una fila de alto fijo se
        // derrama sobre la siguiente y se lee superpuesto.
        wrap ? "items-start py-0.5" : "items-center overflow-hidden"
      } ${
        // El borde izquierdo tiene un solo dueño por fila: seleccionada gana
        // sobre viva, porque es lo que el usuario acaba de hacer.
        isSelected
          ? "border-l-2 border-primary bg-primary-50"
          : isLive
            ? "border-l-2 border-primary bg-default-50"
            : "border-l-2 border-transparent"
      } ${clickable ? "cursor-pointer hover:bg-default-100 focus-visible:ring-2 focus-visible:ring-primary" : ""}`}
    >
      {isCol("date") && (
        <span
          style={cell("date")}
          className={`shrink-0 whitespace-nowrap tabular-nums text-default-600`}
        >
          {ts.day}
        </span>
      )}
      {/* Fecha y hora son el dato con el que se cruza un log contra un deploy
          o un incidente: van en el peso más fuerte de la fila. Los
          milisegundos quedan atenuados — sólo importan cuando ya estás
          mirando la línea. */}
      {isCol("time") && (
        <span
          style={cell("time")}
          className={`shrink-0 whitespace-nowrap tabular-nums font-semibold text-default-700`}
        >
          {ts.time}
          {ts.ms && <span className="font-normal text-default-400">.{ts.ms}</span>}
        </span>
      )}
      {/* La letra lleva el nombre completo en el `title`: el color y la
          inicial alcanzan para barrer el feed, pero un `E` suelto no se
          explica solo la primera vez. */}
      {isCol("level") && (
        <span
          title={meta.label}
          style={cell("level")}
          className={`shrink-0 font-semibold ${meta.text}`}
        >
          {meta.letter}
        </span>
      )}
      {isCol("source") && (
        <span
          title={sourceKey}
          style={cell("source")}
          className={`shrink-0 truncate ${sourceColor(sourceKey)} ${
            isHoveredSource ? "font-semibold" : ""
          }`}
        >
          {sourceKey}
        </span>
      )}
      {isCol("logger") && (
        <span
          style={cell("logger")}
          className={`shrink-0 truncate text-default-500`}
        >
          {line.logger || "—"}
        </span>
      )}
      {/* Los tres campos que antes vivían en el modal. En una celda de 48px
          no entra una frase, así que el vacío es un guion largo — la
          excepción a "nunca `-`" está documentada en el `_VIEW.md`. */}
      {isCol("container") && (
        <span
          style={cell("container")}
          className={`shrink-0 truncate text-default-500`}
        >
          {line.container_name || "—"}
        </span>
      )}
      {isCol("stream") && (
        <span
          style={cell("stream")}
          className={`shrink-0 truncate text-default-500`}
        >
          {line.stream || "—"}
        </span>
      )}
      {isCol("lineno") && (
        <span
          style={cell("lineno")}
          className={`shrink-0 truncate tabular-nums text-default-500`}
        >
          {line.lineno ?? "—"}
        </span>
      )}
      {wrap ? (
        <LineBody line={line} msgClassName={meta.text} />
      ) : (
        <span className={`flex-1 min-w-0 ${meta.text} truncate`}>
          {line.msg}
        </span>
      )}
    </div>
  );
}

interface LineBodyProps {
  line: LogLineVM;
  msgClassName: string;
}

/** Cuerpo de la fila con `wrap` activo: mensaje arriba, `exc_info` debajo si
 *  vino en el registro. El resto de los campos del log ya están en las columnas
 *  o son los criterios por los que el usuario filtró — mostrarlos acá sería
 *  ruido. El `<pre>` ocupa el mismo carril que el `msg` (columna `flex-1`), así
 *  queda visualmente atado a esta línea y no al inicio de la fila. */
function LineBody({ line, msgClassName }: LineBodyProps) {
  const excInfo = line.exc_info ? String(line.exc_info) : null;
  return (
    <div className="flex-1 min-w-0 flex flex-col gap-1">
      <span className={`${msgClassName} whitespace-pre-wrap break-words`}>
        {line.msg}
      </span>
      {excInfo && (
        <pre className="text-[10px] leading-snug text-danger bg-danger-50/60 border-l-2 border-danger-300 rounded-sm px-2 py-1 whitespace-pre-wrap break-words overflow-x-auto max-h-96 overflow-y-auto">
          {excInfo}
        </pre>
      )}
    </div>
  );
}
