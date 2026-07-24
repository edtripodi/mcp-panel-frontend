import { Button } from "@heroui/button";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { getBuscarLogs, getListarFuentesLogs } from "../../../api/logsClient";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { CopyButton } from "../../../components/CopyButton";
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
  LOGS_RANGE_LABELS,
  hasSomethingToShow,
  missingSelectionLabel,
  type LogsFiltersState,
  type LogsViewState,
  type SourceSelection,
} from "../types/filters";
import type { LogFeedItem, LogLineVM } from "../types/logLine";
import type { LogsLagMark, LogsWsState } from "../types/logsWs";
import { formatLogDay, formatLogTime } from "../utils/formatLogTime";
import { matchesLiveFilters, matchesSelection } from "../utils/liveFilter";
import { describeSelection } from "../utils/sourceSelection";
import {
  compareLogTs, mergeBackfillAndLive, mergeHistoryPages,
} from "../utils/mergeLogLines";
import {
  filtersToServerParams,
  parseLogKey,
  resolveLogsRange,
  selectionToQueryPlan,
} from "../utils/serializeFilters";
import { downloadLogs } from "../utils/downloadLogs";
import {
  formatLogLinesAsJson, formatLogLinesAsText,
} from "../utils/formatLogLines";
import {
  EMPTY_LINE_SELECTION,
  hasSelection,
  nextSelection,
  selectAll,
  selectedLines,
  toIdSet,
  type LineSelection,
} from "../utils/selectionRange";
import { LogsFilterBar } from "./LogsFilterBar";
import { LogsPreferencesMenu } from "./LogsPreferencesMenu";
import { LogsSplitFeed } from "./LogsSplitFeed";
import { LogsStatusBar } from "./LogsStatusBar";
import { LogsToolbar } from "./LogsToolbar";

export interface LogsConsolePanelProps {
  /** Número visible del terminal dentro del workspace. */
  index: number;
  /** Qué fuentes mirar. **Vacía = nada**: el terminal pide que elijas. */
  selection: SourceSelection;
  filters: LogsFiltersState;
  onPatchFilters: (patch: Partial<LogsFiltersState>) => void;
  view: LogsViewState;
  onPatchView: (patch: Partial<LogsViewState>) => void;
  /** Ring buffer compartido del vivo, provisto por `LogsWorkspace`. El pane
   *  deriva de acá lo suyo — no se queda con una copia. */
  liveLines: readonly LogLineVM[];
  lags: readonly LogsLagMark[];
  wsState: LogsWsState;
  onReconnect: () => void;
  /** Fracción del alto que se queda la banda congelada al partirse el feed.
   *  Es una sola para todos los terminales: la maneja el workspace. */
  splitFraction: number;
  onSplitFractionChange: (next: number) => void;
  /** Requests paralelos que este terminal tiene permitido pedirle al
   *  histórico. Es el presupuesto global repartido — ver `targetBudget`. */
  targetBudget?: number;
  /** Terminal con el foco: el que responde a `Esc Esc`. Lo marca un borde. */
  isActive?: boolean;
  /** Click en cualquier parte del terminal. */
  onActivate?: () => void;
  isZoomed?: boolean;
  /** Otro terminal está maximizado: éste se rendea como rail. */
  isCollapsed?: boolean;
  onToggleZoom?: () => void;
  /** Ausente ⇒ el terminal no se puede cerrar (es el único). */
  onClose?: () => void;
  /** `embedded` sólo cambia el CTA de "abrir consola completa": desde el
   *  #2250 los filtros viven en la barra del terminal en las dos variantes. */
  variant?: "full" | "embedded";
  /** Sólo embebido; ausente ⇒ no se rendea el CTA. */
  onOpenFullConsole?: () => void;
}

/** Página inicial del histórico y paso de "cargar más". El techo es del
 *  endpoint (2000). */
const PAGE_SIZE = 200;
const MAX_LIMIT = 2000;
/** Techo de la lista final. Mismo valor que el ring del workspace. */
const LIVE_CAP = 5000;

interface ConsoleState {
  /** ISO del instante en que se soltó el feed, o `null` si viene pegado al
   *  final. **`follow` es derivado de acá** (`detachedAt === null`): un solo
   *  estado en vez de dos que puedan discrepar.
   *
   *  Con el corte puesto la banda de lectura se filtra por timestamp y por
   *  lo tanto **no crece** — el scroll no se mueve bajo el dedo, que es lo
   *  que el contador de pendientes venía parcheando. */
  detachedAt: string | null;
  wrap: boolean;
  /** Instante en que se congeló el volcado, o `null` si corre. El buffer del
   *  workspace sigue llenándose igual — lo que se congela es la vista de ESTE
   *  terminal, así que `paused` es derivado y no hay dos estados que puedan
   *  discrepar. */
  pausedAt: string | null;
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
  /** Dos anclas; el rango se deriva en render. Ver `selectionRange.ts`. */
  selection: LineSelection;
}

/** UN terminal de la consola: backfill histórico propio + su vista derivada
 *  del ring buffer compartido.
 *
 *  **No toca el WS**: la conexión, el flush y los topics son de
 *  `LogsWorkspace` (ver el comentario de cabecera de ese archivo).
 *
 *  Agnóstico al contenedor — no rendea `Card`, `Modal`, `Drawer`, `<h1>` ni
 *  botón de cierre. En `/logs` el padre es una `Card`; en `/infraestructura`
 *  es el `InfraDetailDrawer`, que ya trae header y X. */
export function LogsConsolePanel({
  index, selection, filters, onPatchFilters, view, onPatchView,
  liveLines, lags, wsState, onReconnect,
  splitFraction, onSplitFractionChange, targetBudget,
  isActive = false, onActivate,
  isZoomed = false, isCollapsed = false,
  onToggleZoom, onClose,
  variant = "full", onOpenFullConsole,
}: LogsConsolePanelProps) {
  const [state, setState] = useState<ConsoleState>({
    detachedAt: null,
    // Envolver por defecto: un mensaje cortado esconde justo la parte que
    // importa (el traceback, el payload) y obliga a abrir el detalle.
    wrap: true,
    pausedAt: null,
    hoveredSource: null,
    clearedAt: null,
    limit: PAGE_SIZE,
    anchorMs: Date.now(),
    selection: EMPTY_LINE_SELECTION,
  });
  /** Instante del último `Escape`, para el atajo de cerrar con dos seguidos.
   *  Fuera de React: no hay nada que rendear con esto. */
  const escArmedAt = useRef<number | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const paused = state.pausedAt !== null;
  const follow = state.detachedAt === null;
  const patch = (p: Partial<ConsoleState>) =>
    setState((prev) => ({ ...prev, ...p }));

  // Preferencia de columnas: localStorage por `tableId`, como el resto de las
  // tablas del panel. Es la misma consola en `/logs` y en el drawer de
  // Infraestructura, así que comparten el mismo id a propósito.
  const [storedColumns, setStoredColumns] = useState<
    TableColumnVisibility<LogColumnKey>
  >(() => getStoredVisibility(LOGS_FEED_TABLE_ID, LOG_COLUMNS));
  const handleColumnsChange = (next: TableColumnVisibility<LogColumnKey>) => {
    setStoredColumns(next);
    setStoredVisibility(LOGS_FEED_TABLE_ID, next);
  };

  // Con una sola fuente, la columna repite 200 veces lo que el encabezado del
  // terminal ya dice: se apaga sola y devuelve 150px al mensaje. **El menú de
  // columnas define el máximo; el contexto del terminal define qué entra de
  // ese máximo.** Se deriva de la selección y no de las líneas en pantalla
  // para que no parpadee cuando aparece la primera línea de otra fuente.
  const columns = useMemo<TableColumnVisibility<LogColumnKey>>(() => {
    const single =
      selection.length === 1 &&
      (parseLogKey(selection[0])?.component ?? "*") !== "*";
    return single ? { ...storedColumns, source: false } : storedColumns;
  }, [storedColumns, selection]);

  // Catálogo de fuentes del entorno de ESTE terminal, para su menú de
  // contenedores. La query key es sólo el entorno, así que cuatro terminales
  // mirando sandbox comparten una única request.
  const sourcesQuery = useQuery({
    queryKey: ["getListarFuentesLogs", filters.env],
    queryFn: () =>
      getListarFuentesLogs(filters.env === "all" ? {} : { env: filters.env }),
    staleTime: 60_000,
  });

  // ---- Histórico (server-side) -------------------------------------------

  const queryPlan = useMemo(
    () => selectionToQueryPlan(selection, targetBudget),
    [selection, targetBudget],
  );

  const range = useMemo(
    () => resolveLogsRange(filters, state.anchorMs),
    [filters, state.anchorMs],
  );

  // Sin fuentes o sin niveles el terminal no pide nada: no hay query que
  // disparar ni topic al que suscribirse, y el feed lo explica.
  const ready = hasSomethingToShow(filters);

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
    enabled: ready,
    placeholderData: keepPreviousData,
  });

  // `keepPreviousData` sostiene la última respuesta para que cambiar un
  // filtro no parpadee en blanco — pero cuando el terminal deja de tener algo
  // que pedir hay que soltarla, o destildar todos los niveles seguiría
  // mostrando las líneas de antes.
  const backfill = useMemo(
    () => (ready ? mergeHistoryPages(historyQuery.data ?? [], state.limit) : NO_LINES),
    [ready, historyQuery.data, state.limit],
  );

  // ---- Vista del vivo (derivada del buffer compartido) --------------------

  // Filtro client-side autorizado: el WS sólo filtra por topic; nivel/q/regex
  // se aplican al buffer live. El histórico sigue 100% server-side.
  //
  // La pausa entra acá y no en el flush: el volcado es compartido por los
  // cuatro terminales, así que congelarlo dejaría a los otros tres sin
  // líneas. Cortar por `pausedAt` da el mismo resultado visible — lo que
  // llegó durante la pausa aparece de golpe al reanudar — y es derivación,
  // no un segundo estado.
  const liveVisible = useMemo(() => {
    const cut = state.pausedAt;
    if (!ready) return NO_LINES;
    return liveLines.filter(
      (l) =>
        matchesSelection(l, selection) &&
        matchesLiveFilters(l, filters) &&
        (cut === null || compareLogTs(l.ts, cut) <= 0),
    );
  }, [liveLines, selection, filters, ready, state.pausedAt]);

  const visibleLags = useMemo(() => {
    const cut = state.pausedAt;
    if (cut === null) return lags;
    return lags.filter((m) => compareLogTs(m.at, cut) <= 0);
  }, [lags, state.pausedAt]);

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

  // ---- Detach: lo congelado vs. lo que siguió entrando --------------------

  const split = useMemo(
    () => splitAtDetach(lines, visibleLags, state.detachedAt),
    [lines, visibleLags, state.detachedAt],
  );

  const items = useMemo(
    () => buildFeedItems(split.staticLines, split.staticLags),
    [split],
  );

  // La banda de abajo es toda vivo y del mismo día que el final de la de
  // arriba: sin estos dos cortes gastaría sus dos primeras filas repitiendo
  // el rótulo del día y el "en vivo desde".
  const freshItems = useMemo(
    () =>
      buildFeedItems(split.freshLines, split.freshLags, {
        markLiveStart: false,
        startDay: lastDayOf(split.staticLines),
      }),
    [split],
  );

  // ---- Selección por rango ------------------------------------------------

  const picked = useMemo(
    () => selectedLines(lines, state.selection),
    [lines, state.selection],
  );
  const pickedIds = useMemo(() => toIdSet(picked), [picked]);

  const handleSelectLine = (line: LogLineVM, extend: boolean) =>
    patch({ selection: nextSelection(state.selection, line.id, extend) });

  /** Atajos que necesitan el foco adentro (copiar, seleccionar todo). Van en
   *  el contenedor y no en `document` para que, con cuatro terminales,
   *  responda aquel donde está el foco. El `Escape` NO está acá — ver el
   *  efecto de abajo. */
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    // Un `Ctrl+A` adentro del buscador selecciona el texto del buscador.
    if (target?.closest("input, textarea, [contenteditable='true']")) return;

    const mod = e.ctrlKey || e.metaKey;
    if (!mod) return;

    if (e.key.toLowerCase() === "a") {
      if (lines.length === 0) return;
      e.preventDefault();
      patch({ selection: selectAll(lines) });
      return;
    }

    if (e.key.toLowerCase() === "c") {
      // Con texto marcado a mano gana la copia nativa: el usuario pidió ESE
      // pedazo, no las filas enteras.
      if (window.getSelection()?.toString()) return;
      if (picked.length === 0) return;
      e.preventDefault();
      void navigator.clipboard.writeText(
        e.shiftKey
          ? formatLogLinesAsJson(picked)
          : formatLogLinesAsText(picked),
      );
    }
  };

  // El `Escape` se escucha en `window` y no en el contenedor: para apretarlo
  // el foco tendría que estar adentro del terminal, y salvo que acabes de
  // clickear una fila está en el `body`. Era el motivo por el que el atajo
  // anunciado en el menú no hacía nada.
  //
  // Con cuatro terminales hay que elegir a quién le habla: **manda el foco y,
  // si nadie lo tiene, el mouse encima**. Si no aplica ninguno, el Escape no
  // es para ningún terminal y no pasa nada.
  const escState = useRef({
    hasSel: false,
    isActive: false,
    onClose: undefined as (() => void) | undefined,
  });
  escState.current = {
    hasSel: hasSelection(state.selection),
    isActive,
    onClose,
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Un menú abierto se lleva el Escape (lo cierra `MenuBar`): cerrarlo no
      // arma el atajo, o cerrar un menú dejaría el terminal a un Esc de
      // desaparecer.
      if (document.querySelector("[data-logs-menu]")) return;
      // Sólo responde el terminal con el foco, que es el que lleva el borde
      // marcado. Con un solo terminal `isActive` es false y no hay nada que
      // cerrar (`onClose` tampoco existe), así que el atajo queda inerte.
      if (!escState.current.isActive) return;

      e.preventDefault();
      // Primer Esc: limpia la selección si hay. Segundo seguido (o el primero
      // si no había nada seleccionado) cierra el terminal. La ventana de
      // 700ms separa "dos veces seguidas" de "dos veces en la sesión".
      if (escState.current.hasSel) {
        patch({ selection: EMPTY_LINE_SELECTION });
        escArmedAt.current = Date.now();
        return;
      }
      const armed =
        escArmedAt.current !== null && Date.now() - escArmedAt.current < 700;
      if (armed && escState.current.onClose) {
        escArmedAt.current = null;
        escState.current.onClose();
        return;
      }
      escArmedAt.current = Date.now();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Render -------------------------------------------------------------

  /** El gesto de scroll y el botón de la toolbar escriben el MISMO estado
   *  (decisión #14 del `_VIEW.md`), ahora en forma de corte. */
  const handleFollowChange = (next: boolean) =>
    patch({ detachedAt: next ? null : new Date().toISOString() });

  const freshCount = split.freshLines.length;
  // Partir sólo tiene sentido si hay vivo produciendo: con `live=0` o en
  // pausa, scrollear es scrollear y nada más.
  const showSplit =
    state.detachedAt !== null && view.live && !paused && freshCount > 0;

  const canLoadMore =
    backfill.length >= state.limit && state.limit < MAX_LIMIT;

  // Sin fuentes o sin niveles el terminal no está vacío por falta de datos:
  // está esperando que le digan qué mirar, y el copy lo dice con ese verbo.
  const emptyLabel =
    missingSelectionLabel(filters) ??
    "No hay logs para estos filtros en la ventana elegida. Probá ampliar el rango o marcar más niveles.";

  // Colapsado por el zoom de otro terminal: se rendea sólo el rail. El
  // componente **sigue montado** — desmontarlo perdería su histórico
  // cargado, su selección de líneas y su corte de "limpiar" — y por eso el
  // rail puede decir cuántas líneas tiene sin que nadie las cuente por él.
  if (isCollapsed) {
    return (
      <button
        type="button"
        onClick={onToggleZoom}
        className="h-6 w-full flex items-center gap-2 px-2 border-l-2 border-transparent bg-default-100 hover:bg-default-200 font-mono text-[10px] text-default-500 outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span className="shrink-0 font-semibold tabular-nums">[{index}]</span>
        <span className="truncate min-w-0">{describeSelection(selection)}</span>
        <span className="ml-auto shrink-0 tabular-nums text-default-600">
          {lines.length}
        </span>
        <span className="shrink-0">líneas</span>
      </button>
    );
  }

  return (
    // `onKeyDown` en el contenedor: los eventos burbujean desde la fila
    // enfocada. No hay `tabIndex` acá — el foco vive en las filas.
    //
    // El foco del workspace se toma con `mousedown` en fase de captura: hay
    // que ganarle al `click` de la fila, que también selecciona, y a los
    // botones de la toolbar, que no deberían tener que avisar cada uno.
    <div
      // `min-w-0` además de `min-h-0`: en la vista grilla el terminal vive en
      // una celda angosta, y sin esto el ancho mínimo automático del flex
      // (su `min-content`: la fila de columnas fijas del feed) lo derramaba
      // sobre el terminal de al lado en vez de dejar que el feed scrollee.
      ref={boxRef}
      data-logs-pane=""
      // El foco se toma en `mousedown` y en fase de **captura**: hay que
      // ganarle al `click` de la fila (que selecciona) y a los botones de la
      // barra, que si no tendrían que avisar cada uno.
      onMouseDownCapture={onActivate}
      // El borde vive siempre — transparente cuando no tiene el foco — para
      // que activar un terminal no mueva 1px el layout de los otros.
      className={`flex flex-col h-full min-h-0 min-w-0 gap-2 rounded-md border ${
        isActive ? "border-primary" : "border-transparent"
      }`}
      onKeyDown={handleKeyDown}
    >
      <LogsFilterBar
        index={index}
        filters={filters}
        onPatch={onPatchFilters}
        sources={sourcesQuery.data}
        sourcesLoading={sourcesQuery.isLoading}
        sourcesError={sourcesQuery.isError ? sourcesQuery.error : null}
        anchorMs={state.anchorMs}
        preferences={
          <LogsPreferencesMenu
            follow={follow}
            onToggleFollow={() => handleFollowChange(!follow)}
            wrap={state.wrap}
            onToggleWrap={() => patch({ wrap: !state.wrap })}
            textZoom={filters.textZoom}
            onTextZoomChange={(textZoom) => onPatchFilters({ textZoom })}
            columns={LOG_COLUMNS}
            columnsValue={storedColumns}
            onColumnsChange={handleColumnsChange}
            // El buffer del vivo es compartido y no se vacía desde acá:
            // recargar vuelve a anclar la ventana y suelta el corte de
            // "limpiar". Lo que el histórico vuelva a traer se dedupea contra
            // el vivo por identidad de línea, así que no se duplica nada.
            onReload={() =>
              patch({ anchorMs: Date.now(), limit: PAGE_SIZE, clearedAt: null })
            }
            isFetching={historyQuery.isFetching}
            onClear={() => patch({ clearedAt: new Date().toISOString() })}
            onDownload={() =>
              downloadLogs(lines, downloadContext(filters, selection))
            }
            canDownload={lines.length > 0}
            isZoomed={isZoomed}
            onToggleZoom={onToggleZoom}
            onClose={onClose}
          />
        }
        actions={
      <LogsToolbar
        live={view.live}
        paused={paused}
        onToggleLive={() => onPatchView({ live: !view.live })}
        onTogglePause={() =>
          patch({ pausedAt: paused ? null : new Date().toISOString() })
        }
        endContent={
          <>
            {picked.length > 0 && (
              <CopyButton
                text={formatLogLinesAsText(picked)}
                ariaLabel={`Copiar las ${picked.length} líneas seleccionadas`}
                tooltip={`Copiar ${picked.length} ${picked.length === 1 ? "línea" : "líneas"}: hora y mensaje · Ctrl+Shift+C para el JSON crudo`}
                variant="flat"
                color="primary"
              />
            )}
            {onOpenFullConsole && (
              <Button size="sm" variant="flat" onPress={onOpenFullConsole}>
                Abrir consola completa
              </Button>
            )}
          </>
        }
      />
        }
      />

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

      {historyQuery.isError && <ApiErrorMessage error={historyQuery.error} />}

      <LogsSplitFeed
        staticItems={items}
        liveItems={freshItems}
        detachedAt={state.detachedAt}
        splitEnabled={showSplit}
        onFollowChange={handleFollowChange}
        fraction={splitFraction}
        onFractionChange={onSplitFractionChange}
        wrap={state.wrap}
        zoom={filters.textZoom}
        columns={columns}
        isLoading={historyQuery.isLoading}
        emptyLabel={emptyLabel}
        hoveredSource={state.hoveredSource}
        onHoverSource={(hoveredSource) => patch({ hoveredSource })}
        selectedIds={pickedIds}
        onSelectLine={handleSelectLine}
      />

      <LogsStatusBar
        lineCount={lines.length}
        rangeLabel={rangeLabel(range, filters.preset)}
        levels={filters.levels}
        sourceCount={selection.length}
        lagCount={visibleLags.length}
        detachedAt={state.detachedAt}
        paused={paused}
        live={view.live}
        wsState={wsState}
        onReconnect={onReconnect}
        canLoadMore={canLoadMore}
        isFetching={historyQuery.isFetching}
        onLoadMore={() =>
          patch({ limit: Math.min(MAX_LIMIT, state.limit + PAGE_SIZE) })
        }
      />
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

const NO_LINES: readonly LogLineVM[] = [];
const NO_LAGS: readonly LogsLagMark[] = [];

interface DetachSplit {
  staticLines: readonly LogLineVM[];
  staticLags: readonly LogsLagMark[];
  freshLines: readonly LogLineVM[];
  freshLags: readonly LogsLagMark[];
}

/** Parte la lista por el corte del detach. Sin corte no copia nada: es el
 *  camino caliente (una vez por flush, por terminal). */
function splitAtDetach(
  lines: readonly LogLineVM[],
  lags: readonly LogsLagMark[],
  detachedAt: string | null,
): DetachSplit {
  if (detachedAt === null) {
    return {
      staticLines: lines,
      staticLags: lags,
      freshLines: NO_LINES,
      freshLags: NO_LAGS,
    };
  }
  const staticLines: LogLineVM[] = [];
  const freshLines: LogLineVM[] = [];
  for (const line of lines) {
    if (compareLogTs(line.ts, detachedAt) <= 0) staticLines.push(line);
    else freshLines.push(line);
  }
  const staticLags: LogsLagMark[] = [];
  const freshLags: LogsLagMark[] = [];
  for (const mark of lags) {
    if (compareLogTs(mark.at, detachedAt) <= 0) staticLags.push(mark);
    else freshLags.push(mark);
  }
  return { staticLines, staticLags, freshLines, freshLags };
}

/** Día (en ART) de la última línea, para que la banda de abajo del split no
 *  repita el separador que la de arriba ya mostró. */
function lastDayOf(lines: readonly LogLineVM[]): string {
  const last = lines[lines.length - 1];
  return last ? formatLogDay(last.ts) : "";
}

interface FeedItemsOptions {
  /** Rotular dónde arranca el vivo. Default `true`. */
  markLiveStart?: boolean;
  /** Día ya rotulado por quien va arriba. Default: ninguno. */
  startDay?: string;
}

/** Líneas + marcas de lag → ítems del feed, con los cortes que el usuario
 *  necesita: el día (en ART, que es lo que ve), el arranque del vivo, y los
 *  tramos donde el server descartó eventos. */
function buildFeedItems(
  lines: readonly LogLineVM[],
  lags: readonly LogsLagMark[],
  options: FeedItemsOptions = {},
): LogFeedItem[] {
  const out: LogFeedItem[] = [];
  const sortedLags = [...lags].sort((a, b) => compareLogTs(a.at, b.at));
  let lagIdx = 0;
  let lastDay = options.startDay ?? "";
  let liveMarked = options.markLiveStart === false;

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
  preset: LogsFiltersState["preset"],
): string {
  if (preset !== "custom") return LOGS_RANGE_LABELS[preset];
  if (!range.since && !range.until) return "24 horas (default del server)";
  if (range.since && range.until) {
    return `${formatLogDay(range.since)} → ${formatLogDay(range.until)}`;
  }
  if (range.since) return `Desde ${formatLogDay(range.since)}`;
  return `Hasta ${formatLogDay(range.until ?? "")}`;
}
