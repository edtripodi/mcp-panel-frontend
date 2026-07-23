import { useEffect, useRef, useState } from "react";
import type { LogFeedItem, LogLineVM } from "../types/logLine";
import { formatLogDay, formatLogTime } from "../utils/formatLogTime";
import { levelMeta } from "../utils/levelMeta";

export interface LogsFeedProps {
  items: LogFeedItem[];
  /** Envolver mensajes largos en varias líneas. Apaga el windowing. */
  wrap: boolean;
  /** Pegar el scroll al final cuando entran líneas nuevas. */
  follow: boolean;
  isLoading: boolean;
  emptyLabel: string;
  /** Ausente ⇒ las líneas no son clickeables (no hay dónde abrirlas). */
  onSelectLine?: (line: LogLineVM) => void;
  selectedId?: string;
  /** `service/component` resaltado. Estado local del contenedor del feed —
   *  sin Context: sólo las filas reaccionan, ni el árbol ni los contadores. */
  hoveredSource?: string | null;
  onHoverSource?: (source: string | null) => void;
}

/** Alto exacto de una fila en modo compacto. El windowing depende de que
 *  TODOS los ítems midan lo mismo: filas, dividers y marcas de lag. */
const ROW_H = 22;
const OVERSCAN = 24;
/** Con `wrap` las filas miden distinto y el windowing no aplica; se rendea
 *  la cola del buffer, que es lo que se está mirando. */
const WRAP_TAIL = 600;

/** Viewport del feed con windowing propio (sin `react-window`: el panel no
 *  suma dependencias). Sólo se montan las filas visibles + overscan.
 *
 *  El offset del window se aplica con `padding`, **no** con `transform`: un
 *  ancestro transformado crea un containing block y rompe el `position:
 *  sticky` del separador de día. */
export function LogsFeed({
  items, wrap, follow, isLoading, emptyLabel, onSelectLine, selectedId,
  hoveredSource = null, onHoverSource,
}: LogsFeedProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [viewport, setViewport] = useState({ top: 0, height: 480 });

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      setViewport((prev) => ({ ...prev, height: el.clientHeight }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Auto-scroll al final. Efecto sobre el DOM, no sincronización de estado:
  // depende del largo de la lista y del flag, nada más.
  useEffect(() => {
    if (!follow) return;
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [follow, items.length]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    setViewport({ top: el.scrollTop, height: el.clientHeight });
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
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex-shrink-0 flex items-center gap-2 px-2 py-1 bg-default-100 border-b border-divider text-[10px] uppercase tracking-wide text-default-500 font-mono">
        <span className="w-[92px] shrink-0">Hora</span>
        <span className="w-[68px] shrink-0">Nivel</span>
        <span className="w-[150px] shrink-0">Fuente</span>
        <span className="flex-1 min-w-0">Mensaje</span>
      </div>

      <div
        ref={scrollRef}
        onScroll={handleScroll}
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
              <DayDivider label={syntheticDay} wrap={wrap} />
            )}
            {windowed.map((item) => (
              <FeedRow
                key={item.id}
                item={item}
                wrap={wrap}
                isSelected={item.kind === "line" && item.id === selectedId}
                hoveredSource={hoveredSource}
                onSelectLine={onSelectLine}
                onHoverSource={onHoverSource}
              />
            ))}
          </div>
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
}

/** Separador de día. `sticky top-0` con superficie opaca: queda anclado
 *  mientras se recorren logs de esa fecha y la siguiente lo empuja. */
function DayDivider({ label, wrap }: DayDividerProps) {
  return (
    <div
      style={wrap ? undefined : { height: ROW_H }}
      className="sticky top-0 z-10 flex items-center gap-2 px-2 overflow-hidden bg-content1 text-[10px] uppercase tracking-wide text-default-500"
    >
      <span className="flex-1 border-t border-divider" />
      <span className="shrink-0 font-medium">{label}</span>
      <span className="flex-1 border-t border-divider" />
    </div>
  );
}

interface FeedRowProps {
  item: LogFeedItem;
  wrap: boolean;
  isSelected: boolean;
  hoveredSource: string | null;
  onSelectLine?: (line: LogLineVM) => void;
  onHoverSource?: (source: string | null) => void;
}

function FeedRow({
  item, wrap, isSelected, hoveredSource, onSelectLine, onHoverSource,
}: FeedRowProps) {
  if (item.kind === "divider") {
    if (item.tone === "day") return <DayDivider label={item.label} wrap={wrap} />;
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

  return (
    <div
      style={wrap ? undefined : { height: ROW_H }}
      onMouseEnter={() => onHoverSource?.(sourceKey)}
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      aria-label={clickable ? `Ver detalle de la línea de ${line.service}` : undefined}
      onClick={clickable ? () => onSelectLine?.(line) : undefined}
      onKeyDown={
        clickable
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelectLine?.(line);
              }
            }
          : undefined
      }
      className={`flex gap-2 px-2 font-mono text-xs outline-none ${
        // Sin `overflow-hidden` el contenido de una fila de alto fijo se
        // derrama sobre la siguiente y se lee superpuesto.
        wrap ? "items-start py-0.5" : "items-center overflow-hidden"
      } ${isLive ? "border-l-2 border-primary bg-default-50" : "border-l-2 border-transparent"} ${
        isSelected ? "bg-primary-50" : ""
      } ${clickable ? "cursor-pointer hover:bg-default-100 focus-visible:ring-2 focus-visible:ring-primary" : ""}`}
    >
      {/* `HH:mm:ss.SSS` son 12 chars que a 12px de ui-monospace miden ~86.4px:
          con 86px el último dígito wrapeaba a una segunda línea y la fila
          pasaba de 22px a 32px, rompiendo el ROW_H del windowing. */}
      <span className="w-[92px] shrink-0 whitespace-nowrap text-default-400 tabular-nums">
        {formatLogTime(line.ts)}
      </span>
      <span className={`w-[68px] shrink-0 ${meta.text}`}>{meta.label}</span>
      <span
        className={`w-[150px] shrink-0 truncate ${
          isHoveredSource ? "text-primary font-medium" : "text-default-500"
        }`}
      >
        {sourceKey}
      </span>
      <span
        className={`flex-1 min-w-0 ${meta.text} ${
          wrap ? "whitespace-pre-wrap break-words" : "truncate"
        }`}
      >
        {line.msg}
      </span>
    </div>
  );
}
