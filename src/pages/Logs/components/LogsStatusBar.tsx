import { ArrowUp } from "lucide-react";
import type { LogsWsState } from "../types/logsWs";
import { formatLogTime } from "../utils/formatLogTime";
import { LogsConnectionChip } from "./LogsConnectionChip";

export interface LogsStatusBarProps {
  /** Líneas que el terminal está mostrando ahora mismo. */
  lineCount: number;
  /** Ventana del histórico, ya resuelta a texto ("1 hora", "24/07 → 25/07"). */
  rangeLabel: string;
  /** Niveles filtrados; vacío = el implícito, que depende de `includeDebug`. */
  levels: readonly string[];
  /** Sin niveles elegidos, ¿entra DEBUG? Ver `effectiveLevels`. */
  includeDebug: boolean;
  /** Fuentes que mira el terminal; 0 = todo el entorno. */
  sourceCount: number;
  /** Marcas de backpressure en pantalla. */
  lagCount: number;
  detachedAt: string | null;
  paused: boolean;
  live: boolean;
  wsState: LogsWsState;
  onReconnect: () => void;
  canLoadMore: boolean;
  isFetching: boolean;
  onLoadMore: () => void;
}

/** Status line al pie del terminal, estilo tmux: una franja de 20px que dice
 *  en qué estado está la consola sin gastar una fila de la toolbar por dato.
 *
 *  Se lleva lo que antes ocupaba dos bandas horizontales enteras: los chips
 *  de "N líneas" y "Ventana: 1 hora", el estado de la conexión, y el botón
 *  de "cargar 200 líneas más viejas" (que tenía una fila para él solo). */
export function LogsStatusBar({
  lineCount, rangeLabel, levels, includeDebug, sourceCount, lagCount,
  detachedAt, paused, live, wsState, onReconnect,
  canLoadMore, isFetching, onLoadMore,
}: LogsStatusBarProps) {
  return (
    <div className="flex-shrink-0 flex items-center gap-2 px-2 h-5 bg-default-100 border-t border-t-divider font-mono text-[10px] text-default-500 overflow-hidden">
      {canLoadMore && (
        <button
          type="button"
          onClick={onLoadMore}
          disabled={isFetching}
          className="shrink-0 flex items-center gap-0.5 text-primary uppercase rounded outline-none focus-visible:ring-2 focus-visible:ring-primary hover:underline disabled:opacity-50 disabled:no-underline"
        >
          <ArrowUp size={10} />
          {isFetching ? "cargando…" : "200 más viejas"}
        </button>
      )}

      <Cell>
        <span className="tabular-nums text-default-600">{lineCount}</span>{" "}
        {lineCount === 1 ? "línea" : "líneas"}
      </Cell>

      <Cell>{rangeLabel}</Cell>

      <Cell>
        {levels.length > 0
          ? levels.join(",")
          : includeDebug
            ? "todos los niveles"
            : "sin debug"}
      </Cell>

      <Cell>
        {sourceCount === 0
          ? "todo el entorno"
          : `${sourceCount} ${sourceCount === 1 ? "fuente" : "fuentes"}`}
      </Cell>

      {lagCount > 0 && (
        <Cell>
          <span className="text-warning">
            {lagCount} {lagCount === 1 ? "corte" : "cortes"} por backpressure
          </span>
        </Cell>
      )}

      {paused && <Cell><span className="text-warning">en pausa</span></Cell>}

      {detachedAt !== null && (
        <Cell>
          <span className="text-primary">
            congelado {formatLogTime(detachedAt)}
          </span>
        </Cell>
      )}

      {live && (
        <div className="ml-auto shrink-0 flex items-center">
          <LogsConnectionChip state={wsState} onReconnect={onReconnect} />
        </div>
      )}
    </div>
  );
}

/** Celda de la status line, con el separador `·` que las une. El primer
 *  hijo no lo lleva porque el `first:hidden` del separador lo resuelve sin
 *  que el consumidor tenga que contar posiciones. */
function Cell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <span aria-hidden className="shrink-0 text-default-300 first:hidden">
        ·
      </span>
      <span className="shrink-0 truncate">{children}</span>
    </>
  );
}
