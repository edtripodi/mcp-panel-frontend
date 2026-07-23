import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowUp } from "lucide-react";
import {
  useEffect, useMemo, useRef, useState, useSyncExternalStore,
} from "react";
import { getBuscarLogs } from "../../../api/logsClient";
import { logsWs, type LogsWsPayload } from "../../../api/logsWsClient";
import type { LogEnv } from "../../../api/types";
import { getAccessToken } from "../../../auth/token";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { TableColumnsMenu } from "../../../components/TableColumnsMenu";
import {
  getStoredVisibility,
  setStoredVisibility,
  type TableColumnVisibility,
} from "../../../lib/tableColumns";
import {
  LOG_COLUMNS,
  LOGS_FEED_TABLE_ID,
  type LogColumnKey,
} from "../utils/logColumns";
import {
  EMPTY_LOGS_FILTERS,
  LOGS_RANGE_LABELS,
  type LogsFiltersState,
  type LogsViewState,
  type SourceSelection,
} from "../types/filters";
import type { LogFeedItem, LogLineVM } from "../types/logLine";
import type { LogsLagMark } from "../types/logsWs";
import { formatLogDay, formatLogTime } from "../utils/formatLogTime";
import { matchesLiveFilters, matchesSelection } from "../utils/liveFilter";
import {
  compareLogTs, mergeBackfillAndLive, mergeHistoryPages,
} from "../utils/mergeLogLines";
import {
  filtersToServerParams,
  resolveLogsRange,
  selectionToQueryPlan,
} from "../utils/serializeFilters";
import { downloadLogs } from "../utils/downloadLogs";
import { topicsForSelection } from "../utils/topicsForSelection";
import { LogLineModal } from "./LogLineModal";
import { LogsConnectionChip } from "./LogsConnectionChip";
import { LogsFeed } from "./LogsFeed";
import { LogsFilters } from "./LogsFilters";
import { LogsToolbar } from "./LogsToolbar";

export interface LogsConsolePanelProps {
  /** Qué fuentes mirar. Vacía = todas las del entorno filtrado. */
  selection: SourceSelection;
  filters: LogsFiltersState;
  onPatchFilters: (patch: Partial<LogsFiltersState>) => void;
  view: LogsViewState;
  onPatchView: (patch: Partial<LogsViewState>) => void;
  /** `full`: toolbar completa + modal de detalle. `embedded`: filtros
   *  adentro (no hay columna lateral) y alto acotado. */
  variant?: "full" | "embedded";
  /** Sólo embebido; ausente ⇒ no se rendea el CTA. */
  onOpenFullConsole?: () => void;
}

/** Página inicial del histórico y paso de "cargar más". El techo es del
 *  endpoint (2000). */
const PAGE_SIZE = 200;
const MAX_LIMIT = 2000;
/** Cada cuánto se vuelca el buffer del WS al estado. Un `setState` por
 *  línea repintaría la consola ~27 veces por segundo. */
const FLUSH_MS = 250;
/** Techo del ring del vivo + de la lista final. */
const LIVE_CAP = 5000;
const LAG_CAP = 50;
const BOTH_ENVS: readonly LogEnv[] = ["sandbox", "prod"];

interface ConsoleState {
  follow: boolean;
  wrap: boolean;
  paused: boolean;
  /** `service/component` resaltado al pasar el mouse. Local: ni el árbol ni
   *  los contadores reaccionan. */
  hoveredSource: string | null;
  /** Ítems escondidos por "limpiar" — corte, no borrado: el backfill sigue
   *  en la cache de TanStack. */
  clearedAt: string | null;
  limit: number;
  /** Instante contra el que se calcula la ventana relativa del histórico.
   *  Ver `resolveLogsRange`. */
  anchorMs: number;
}

interface LiveBuffer {
  lines: LogLineVM[];
  lags: LogsLagMark[];
}

/** Consola de logs: backfill histórico + tail en vivo.
 *
 *  Agnóstica al contenedor — no rendea `Card`, `Modal`, `Drawer`, `<h1>` ni
 *  botón de cierre. En `/logs` el padre es una `Card`; en `/infraestructura`
 *  es el `InfraDetailDrawer`, que ya trae header y X. */
export function LogsConsolePanel({
  selection, filters, onPatchFilters, view, onPatchView,
  variant = "full", onOpenFullConsole,
}: LogsConsolePanelProps) {
  const [state, setState] = useState<ConsoleState>({
    follow: true,
    // Envolver por defecto: un mensaje cortado esconde justo la parte que
    // importa (el traceback, el payload) y obliga a abrir el detalle.
    wrap: true,
    paused: false,
    hoveredSource: null,
    clearedAt: null,
    limit: PAGE_SIZE,
    anchorMs: Date.now(),
  });
  const patch = (p: Partial<ConsoleState>) =>
    setState((prev) => ({ ...prev, ...p }));

  // Preferencia de columnas: localStorage por `tableId`, como el resto de las
  // tablas del panel. Es la misma consola en `/logs` y en el drawer de
  // Infraestructura, así que comparten el mismo id a propósito.
  const [columns, setColumns] = useState<TableColumnVisibility<LogColumnKey>>(
    () => getStoredVisibility(LOGS_FEED_TABLE_ID, LOG_COLUMNS),
  );
  const handleColumnsChange = (next: TableColumnVisibility<LogColumnKey>) => {
    setColumns(next);
    setStoredVisibility(LOGS_FEED_TABLE_ID, next);
  };

  const [live, setLive] = useState<LiveBuffer>({ lines: [], lags: [] });
  const wsState = useSyncExternalStore(logsWs.subscribe, logsWs.getState);

  const envs = useMemo<readonly LogEnv[]>(
    () => (filters.env === "all" ? BOTH_ENVS : [filters.env]),
    [filters.env],
  );

  // ---- Histórico (server-side) -------------------------------------------

  const queryPlan = useMemo(
    () => selectionToQueryPlan(selection),
    [selection],
  );

  const range = useMemo(
    () => resolveLogsRange(filters, view, state.anchorMs),
    [filters, view, state.anchorMs],
  );

  const historyQuery = useQuery({
    queryKey: [
      "getBuscarLogs",
      {
        env: filters.env,
        targets: queryPlan.targets,
        levels: filters.levels,
        logger: filters.logger,
        q: filters.q,
        regex: filters.regex,
        since: range.since ?? "",
        until: range.until ?? "",
        limit: state.limit,
      },
    ],
    queryFn: () =>
      Promise.all(
        queryPlan.targets.map((t) =>
          getBuscarLogs(filtersToServerParams(filters, t, range, state.limit)),
        ),
      ),
    placeholderData: keepPreviousData,
  });

  const backfill = useMemo(
    () => mergeHistoryPages(historyQuery.data ?? [], state.limit),
    [historyQuery.data, state.limit],
  );

  // ---- Tail en vivo (WS) --------------------------------------------------

  const topicsPlan = useMemo(
    () => topicsForSelection(selection, envs),
    [selection, envs],
  );

  // El flush corre en un `setInterval` de larga vida: no puede depender de
  // `state.paused` por closure sin recrear la conexión en cada toggle.
  const pausedRef = useRef(state.paused);
  useEffect(() => {
    pausedRef.current = state.paused;
  }, [state.paused]);

  const pendingRef = useRef<LogsWsPayload[]>([]);

  useEffect(() => {
    if (!view.live) {
      logsWs.disconnect();
      return;
    }
    logsWs.connect(getAccessToken);
    const off = logsWs.onEvent((payload) => {
      pendingRef.current.push(payload);
      // Sin límite, una pausa larga con tráfico alto crece sin techo.
      if (pendingRef.current.length > LIVE_CAP) {
        pendingRef.current = pendingRef.current.slice(-LIVE_CAP);
      }
    });
    const timer = window.setInterval(() => {
      if (pausedRef.current) return;
      if (pendingRef.current.length === 0) return;
      const batch = pendingRef.current;
      pendingRef.current = [];
      setLive((prev) => appendBatch(prev, batch));
    }, FLUSH_MS);

    // Sin StrictMode no hay doble montaje que enmascare una fuga: este
    // cleanup es el único que corre.
    return () => {
      off();
      window.clearInterval(timer);
      logsWs.disconnect();
    };
  }, [view.live]);

  useEffect(() => {
    if (!view.live) return;
    logsWs.setTopics(topicsPlan.topics);
  }, [view.live, topicsPlan.topics]);

  // Filtro client-side autorizado: el WS sólo filtra por topic; nivel/q/regex
  // se aplican al buffer live. El histórico sigue 100% server-side.
  const liveVisible = useMemo(
    () =>
      live.lines.filter(
        (l) =>
          matchesSelection(l, selection, envs) &&
          matchesLiveFilters(l, filters),
      ),
    [live.lines, selection, envs, filters],
  );

  const merged = useMemo(
    () => mergeBackfillAndLive(backfill, liveVisible, LIVE_CAP),
    [backfill, liveVisible],
  );

  // "Limpiar" es un corte por timestamp, no un borrado: lo que llega después
  // sigue entrando y el backfill queda intacto en la cache.
  const lines = useMemo(
    () =>
      state.clearedAt
        ? merged.filter((l) => compareLogTs(l.ts, state.clearedAt ?? "") > 0)
        : merged,
    [merged, state.clearedAt],
  );

  const items = useMemo(
    () => buildFeedItems(lines, live.lags),
    [lines, live.lags],
  );

  const openLine = useMemo(
    () => (view.line ? lines.find((l) => l.id === view.line) ?? null : null),
    [view.line, lines],
  );

  // ---- Render -------------------------------------------------------------

  const canLoadMore =
    backfill.length >= state.limit && state.limit < MAX_LIMIT;

  const emptyLabel =
    selection.length === 0
      ? "Elegí una o varias fuentes en el árbol, o dejá la selección vacía para ver todo el entorno."
      : "No hay logs para estos filtros en la ventana elegida. Probá ampliar el rango o sacar el filtro de nivel.";

  return (
    <div className="flex flex-col h-full min-h-0 gap-2">
      <LogsToolbar
        wrap={state.wrap}
        follow={state.follow}
        live={view.live}
        paused={state.paused}
        isFetching={historyQuery.isFetching}
        onToggleWrap={() => patch({ wrap: !state.wrap })}
        onToggleFollow={() => patch({ follow: !state.follow })}
        onToggleLive={() => onPatchView({ live: !view.live })}
        onTogglePause={() => patch({ paused: !state.paused })}
        onReload={() => {
          setLive({ lines: [], lags: [] });
          patch({ anchorMs: Date.now(), limit: PAGE_SIZE, clearedAt: null });
        }}
        onClear={() => patch({ clearedAt: new Date().toISOString() })}
        onDownload={() => downloadLogs(lines, downloadContext(filters, selection))}
        canDownload={lines.length > 0}
        startContent={
          <>
            <Chip size="sm" variant="flat" color="default">
              {lines.length} líneas
            </Chip>
            {view.live && (
              <LogsConnectionChip
                state={wsState}
                onReconnect={() => logsWs.connect(getAccessToken)}
              />
            )}
            {variant === "full" && (
              <span className="text-xs text-default-500 truncate min-w-0">
                {rangeLabel(range, view.preset)}
              </span>
            )}
          </>
        }
        endContent={
          <>
            <TableColumnsMenu
              columns={LOG_COLUMNS}
              value={columns}
              onChange={handleColumnsChange}
            />
            {onOpenFullConsole && (
              <Button size="sm" variant="flat" onPress={onOpenFullConsole}>
                Abrir consola completa
              </Button>
            )}
          </>
        }
      />

      {/* En `/logs` los filtros viven en la columna izquierda de la página;
          el embed no tiene esa columna, así que se los lleva adentro. */}
      {variant === "embedded" && (
        <LogsFilters
          filters={filters}
          onPatch={onPatchFilters}
          onReset={() => onPatchFilters(EMPTY_LOGS_FILTERS)}
          selection={selection}
          preset={view.preset}
          onPresetChange={(preset) => onPatchView({ preset })}
          showEnvFilter={false}
        />
      )}

      {queryPlan.collapsedToServices && (
        <div className="bg-warning-50 border border-warning-200 rounded-md p-2 text-xs text-warning">
          Seleccionaste más fuentes de las que el histórico puede consultar en
          paralelo: se agrupó por proyecto
          {queryPlan.droppedTargets > 0
            ? ` y quedaron ${queryPlan.droppedTargets} proyectos afuera de esta búsqueda.`
            : "."}{" "}
          El tail en vivo no tiene este límite.
        </div>
      )}

      {topicsPlan.dropped > 0 && view.live && (
        <div className="bg-warning-50 border border-warning-200 rounded-md p-2 text-xs text-warning">
          El bus acepta hasta 50 canales por conexión: {topicsPlan.dropped}{" "}
          quedaron sin suscribir. Acotá la selección para verlos en vivo.
        </div>
      )}

      {state.paused && (
        <div className="bg-warning-50 border border-warning-200 rounded-md p-2 text-xs text-warning">
          Feed congelado — las líneas nuevas se siguen acumulando y aparecen
          al reanudar.
        </div>
      )}

      {historyQuery.isError && <ApiErrorMessage error={historyQuery.error} />}

      {canLoadMore && (
        <div className="flex justify-center">
          <Button
            size="sm"
            variant="light"
            startContent={<ArrowUp size={14} />}
            isDisabled={historyQuery.isFetching}
            onPress={() =>
              patch({ limit: Math.min(MAX_LIMIT, state.limit + PAGE_SIZE) })
            }
          >
            Cargar {PAGE_SIZE} líneas más viejas
          </Button>
        </div>
      )}

      <LogsFeed
        items={items}
        wrap={state.wrap}
        follow={state.follow}
        onFollowChange={(follow) => patch({ follow })}
        columns={columns}
        isLoading={historyQuery.isLoading}
        emptyLabel={emptyLabel}
        hoveredSource={state.hoveredSource}
        onHoverSource={(hoveredSource) => patch({ hoveredSource })}
        selectedId={view.line || undefined}
        onSelectLine={
          variant === "full"
            ? (line) => onPatchView({ line: line.id })
            : undefined
        }
      />

      {variant === "full" && (
        <LogLineModal
          line={openLine}
          onClose={() => onPatchView({ line: "" })}
        />
      )}
    </div>
  );
}

/** Contexto que se escribe en la cabecera del `.log` exportado, para que el
 *  archivo se explique solo cuando se comparte. */
function downloadContext(
  filters: LogsFiltersState,
  selection: SourceSelection,
): string {
  const parts = [`env=${filters.env}`];
  parts.push(
    selection.length > 0
      ? `fuentes=${selection.join(" ")}`
      : "fuentes=todo el entorno",
  );
  if (filters.levels.length > 0) parts.push(`nivel=${filters.levels.join(",")}`);
  if (filters.logger) parts.push(`logger=${filters.logger}`);
  if (filters.q) parts.push(`texto=${filters.q}`);
  if (filters.regex) parts.push(`regex=${filters.regex}`);
  return parts.join(" · ");
}

/** Vuelca un lote del WS al buffer. El orden se garantiza DENTRO de cada
 *  topic, no entre topics: se ordena el lote por `ts` y se anexa — la
 *  ventana de reordenamiento es la del flush (250ms), que es exactamente lo
 *  que el contrato permite prometer. */
function appendBatch(prev: LiveBuffer, batch: LogsWsPayload[]): LiveBuffer {
  const newLines: LogLineVM[] = [];
  const newLags: LogsLagMark[] = [];
  for (const p of batch) {
    if (p.kind === "line") newLines.push(p.line);
    else newLags.push(p.mark);
  }
  newLines.sort((a, b) => compareLogTs(a.ts, b.ts));

  const lines = [...prev.lines, ...newLines];
  const lags = [...prev.lags, ...newLags];
  return {
    lines: lines.length > LIVE_CAP ? lines.slice(lines.length - LIVE_CAP) : lines,
    lags: lags.length > LAG_CAP ? lags.slice(lags.length - LAG_CAP) : lags,
  };
}

/** Líneas + marcas de lag → ítems del feed, con los cortes que el usuario
 *  necesita: el día (en ART, que es lo que ve), el arranque del vivo, y los
 *  tramos donde el server descartó eventos. */
function buildFeedItems(
  lines: readonly LogLineVM[],
  lags: readonly LogsLagMark[],
): LogFeedItem[] {
  const out: LogFeedItem[] = [];
  const sortedLags = [...lags].sort((a, b) => compareLogTs(a.at, b.at));
  let lagIdx = 0;
  let lastDay = "";
  let liveMarked = false;

  const pushLagsUpTo = (ts: string) => {
    while (
      lagIdx < sortedLags.length &&
      compareLogTs(sortedLags[lagIdx].at, ts) <= 0
    ) {
      const mark = sortedLags[lagIdx];
      out.push({ kind: "lag", id: mark.id, topic: mark.topic, at: mark.at });
      lagIdx += 1;
    }
  };

  for (const line of lines) {
    pushLagsUpTo(line.ts);

    const day = formatLogDay(line.ts);
    if (day !== lastDay) {
      out.push({
        kind: "divider",
        id: `day-${day}-${line.id}`,
        label: day,
        tone: "day",
      });
      lastDay = day;
    }

    if (!liveMarked && line.origin === "live") {
      out.push({
        kind: "divider",
        id: `live-${line.id}`,
        label: `en vivo desde ${formatLogTime(line.ts)}`,
        tone: "live",
      });
      liveMarked = true;
    }

    out.push({ kind: "line", id: line.id, line });
  }

  while (lagIdx < sortedLags.length) {
    const mark = sortedLags[lagIdx];
    out.push({ kind: "lag", id: mark.id, topic: mark.topic, at: mark.at });
    lagIdx += 1;
  }

  return out;
}

function rangeLabel(
  range: { since?: string; until?: string },
  preset: LogsViewState["preset"],
): string {
  if (preset !== "custom") return `Ventana: ${LOGS_RANGE_LABELS[preset]}`;
  if (!range.since && !range.until) {
    return "Ventana: 24 horas (default del server)";
  }
  if (range.since && range.until) {
    return `${formatLogDay(range.since)} → ${formatLogDay(range.until)}`;
  }
  if (range.since) return `Desde ${formatLogDay(range.since)}`;
  return `Hasta ${formatLogDay(range.until ?? "")}`;
}
