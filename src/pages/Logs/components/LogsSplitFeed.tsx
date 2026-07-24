import { useEffect, useRef, useState } from "react";
import type { TableColumnVisibility } from "../../../lib/tableColumns";
import type { LogFeedItem, LogLineVM } from "../types/logLine";
import { formatLogTime } from "../utils/formatLogTime";
import type { LogsFeedZoom } from "../utils/feedZoom";
import type { LogColumnKey } from "../utils/logColumns";
import { LogsFeed, type FeedRegion } from "./LogsFeed";
import { ResizeHandle } from "./ResizeHandle";

export interface LogsSplitFeedProps {
  /** Ítems hasta el corte. Con el corte puesto **no crecen**, así que el
   *  scroll no se mueve bajo el dedo mientras se lee. */
  staticItems: LogFeedItem[];
  /** Lo que entró desde el corte. Vacío mientras el feed está enganchado. */
  liveItems: LogFeedItem[];
  /** ISO del instante en que se soltó el feed; `null` = enganchado. */
  detachedAt: string | null;
  /** ¿El dueño quiere partir? (hay vivo produciendo y no está en pausa). El
   *  alto disponible tiene la última palabra. */
  splitEnabled: boolean;
  /** Soltar / volver a enganchar. El gesto de scroll escribe lo mismo que el
   *  botón de la toolbar. */
  onFollowChange: (follow: boolean) => void;
  /** Fracción del alto que se queda la banda congelada. */
  fraction: number;
  onFractionChange: (next: number) => void;
  wrap: boolean;
  /** Tamaño de la letra: las dos bandas comparten el mismo, o el windowing
   *  de cada una calcularía con un `ROW_H` distinto. */
  zoom?: LogsFeedZoom;
  columns: TableColumnVisibility<LogColumnKey>;
  isLoading: boolean;
  emptyLabel: string;
  onSelectLine?: (line: LogLineVM, extend: boolean, region: FeedRegion) => void;
  selectedIds?: ReadonlySet<string>;
  hoveredSource?: string | null;
  onHoverSource?: (source: string | null) => void;
}

/** Alto mínimo de cada banda: 3 filas + su encabezado. */
const MIN_BAND_PX = 88;
/** Por debajo de esto no se parte: el detach congela igual y se avisa con
 *  una franja. Es el caso de una celda chica de la grilla de 4 terminales. */
const MIN_SPLIT_PX = 220;

/** Área de feed de UN terminal. Cuando el feed se suelta y hay vivo
 *  produciendo, se parte en dos bandas — arriba lo congelado (scroll,
 *  selección y copia libres), abajo lo que sigue entrando — separadas por un
 *  `ResizeHandle` arrastrable.
 *
 *  **La estructura del árbol es constante a propósito**: el feed congelado es
 *  siempre el primer hijo y las dos bandas nuevas se agregan *después*. Si el
 *  feed cambiara de posición, React lo remontaría y el scroll saltaría al
 *  tope del buffer justo en el momento en que el usuario acaba de frenar
 *  sobre la línea que quería leer — que es exactamente lo que este split
 *  existe para evitar. Por eso las bandas condicionales rendean `null` en vez
 *  de no rendearse, y por eso el rótulo de "congelado" vive dentro del primer
 *  hijo cuando no se parte. */
export function LogsSplitFeed({
  staticItems, liveItems, detachedAt, splitEnabled, onFollowChange,
  fraction, onFractionChange,
  wrap, zoom, columns, isLoading, emptyLabel,
  onSelectLine, selectedIds, hoveredSource = null, onHoverSource,
}: LogsSplitFeedProps) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [height, setHeight] = useState(0);
  /** Seguimiento de la banda viva. Local y sin persistir: leer tres líneas
   *  hacia arriba en una banda de 100px no es desenganchar la consola. */
  const [liveFollow, setLiveFollow] = useState(true);

  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    setHeight(el.clientHeight);
    const ro = new ResizeObserver(() => setHeight(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const newCount = liveItems.reduce(
    (acc, item) => (item.kind === "line" ? acc + 1 : acc),
    0,
  );

  // Derivado del alto medido, no sincronizado por `useEffect`.
  const isSplit = splitEnabled && height >= MIN_SPLIT_PX;
  const minFraction = height > 0 ? MIN_BAND_PX / height : 0.2;

  const banner =
    detachedAt !== null ? (
      <DetachedBanner
        detachedAt={detachedAt}
        newCount={newCount}
        onReattach={() => onFollowChange(true)}
      />
    ) : null;

  return (
    <div
      ref={boxRef}
      className="flex-1 min-h-0 min-w-0 grid"
      // El handle es una PISTA del grid, no un `absolute` con voladizo: no
      // hay nada que un ancestro con `overflow` pueda recortar (trampa K).
      style={{
        gridTemplateRows: isSplit
          ? `${fraction}fr 6px ${1 - fraction}fr`
          : "1fr",
      }}
    >
      <div className="min-h-0 min-w-0 flex flex-col">
        {/* Sin partir, el rótulo de congelado va acá arriba: el FAB de bajar
            al final ya está, pero no dice desde cuándo ni cuánto falta. */}
        {!isSplit && banner}
        <LogsFeed
          items={staticItems}
          wrap={wrap}
          zoom={zoom}
          follow={detachedAt === null}
          onFollowChange={onFollowChange}
          pendingCount={newCount}
          columns={columns}
          isLoading={isLoading}
          emptyLabel={emptyLabel}
          onSelectLine={onSelectLine}
          selectedIds={selectedIds}
          hoveredSource={hoveredSource}
          onHoverSource={onHoverSource}
          region={isSplit ? "static" : "single"}
        />
      </div>

      {isSplit ? (
        <ResizeHandle
          orientation="horizontal"
          value={fraction}
          onChange={onFractionChange}
          min={minFraction}
          max={1 - minFraction}
          label="Repartir el alto entre lo congelado y el tail en vivo"
        />
      ) : null}

      {isSplit ? (
        <div className="min-h-0 min-w-0 flex flex-col">
          {banner}
          <LogsFeed
            items={liveItems}
            wrap={wrap}
            zoom={zoom}
            follow={liveFollow}
            onFollowChange={setLiveFollow}
            columns={columns}
            isLoading={false}
            emptyLabel="El tail está enganchado pero todavía no llegó ninguna línea nueva."
            onSelectLine={onSelectLine}
            selectedIds={selectedIds}
            hoveredSource={hoveredSource}
            onHoverSource={onHoverSource}
            region="live"
          />
        </div>
      ) : null}
    </div>
  );
}

interface DetachedBannerProps {
  detachedAt: string;
  newCount: number;
  onReattach: () => void;
}

/** Una sola franja de 20px dice las dos cosas: desde cuándo está congelado y
 *  cuánto se está perdiendo. El plan dibujaba un rótulo por banda; dos
 *  franjas costaban 32px de alto para repetir el mismo hecho. */
function DetachedBanner({
  detachedAt, newCount, onReattach,
}: DetachedBannerProps) {
  return (
    <div className="flex-shrink-0 flex items-center gap-2 px-2 h-5 bg-default-100 border-b border-b-divider font-mono text-[10px] uppercase tracking-wide">
      <span className="text-primary font-semibold shrink-0">en vivo</span>
      <span className="text-default-600 tabular-nums shrink-0">
        +{newCount}
      </span>
      <span className="text-default-500 truncate min-w-0">
        congelado {formatLogTime(detachedAt)}
      </span>
      <button
        type="button"
        onClick={onReattach}
        className="ml-auto shrink-0 text-primary uppercase rounded outline-none focus-visible:ring-2 focus-visible:ring-primary hover:underline"
      >
        volver al final
      </button>
    </div>
  );
}
