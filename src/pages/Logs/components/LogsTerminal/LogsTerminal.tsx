import { Button } from "@heroui/button";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { getBuscarLogs, getListarFuentesLogs } from "../../../../api/logsClient";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { CopyButton } from "../../../../components/CopyButton";
import {
  getStoredVisibility,
  setStoredVisibility,
  type TableColumnVisibility,
} from "../../../../lib/tableColumns";
import {
  LOG_COLUMNS,
  LOGS_FEED_TABLE_ID,
  type LogColumnKey,
} from "../../utils/logColumns";
import {
  DEFAULT_LOG_LEVELS,
  EMPTY_LOGS_GLOBAL_OVERRIDE,
  LOGS_RANGE_LABELS,
  applyGlobalOverride,
  globalOverrideIsActive,
  hasSomethingToShow,
  missingSelectionLabel,
  type LogsFiltersState,
  type LogsGlobalOverride,
  type LogsViewState,
  type SourceSelection,
} from "../../types/filters";
import type { LogFeedItem, LogLineVM } from "../../types/logLine";
import type { LogsLagMark, LogsWsState } from "../../types/logsWs";
import type { TerminalId } from "../../types/terminal";
import { formatLogDay, formatLogTime } from "../../utils/formatLogTime";
import { matchesLiveFilters, matchesSelection } from "../../utils/liveFilter";
import { describeSelection } from "../../utils/sourceSelection";
import {
  compareLogTs, mergeBackfillAndLive, mergeHistoryPages,
} from "../../utils/mergeLogLines";
import {
  filtersToServerParams,
  parseLogKey,
  resolveLogsRange,
  selectionToQueryPlan,
} from "../../utils/serializeFilters";
import { downloadLogs } from "../../utils/downloadLogs";
import {
  formatLogLinesAsJson, formatLogLinesAsText,
} from "../../utils/formatLogLines";
import {
  EMPTY_LINE_SELECTION,
  hasSelection,
  nextSelection,
  selectAll,
  selectedLines,
  toIdSet,
  type LineSelection,
} from "../../utils/selectionRange";
import {
  applyContextOffset,
  readContextOffset,
  writeContextOffset,
  type LogsContextOffset,
} from "../../utils/contextOffset";
import {
  eventToBinding,
  parseBinding,
  type LogsShortcutMap,
} from "../../utils/shortcuts";
import type { FeedRegion } from "../LogsFeed";
import { LogsFilterBar } from "../LogsFilterBar";
import { LogsPreferencesMenu } from "../LogsPreferencesMenu";
import { LogsSplitFeed } from "../LogsSplitFeed";
import { LogsStatusBar } from "../LogsStatusBar";
import { LogsToolbar } from "../LogsToolbar";
import { LogsTerminalWindowBar } from "./LogsTerminalWindowBar";
import { LogsTerminalContextMenu, type LogsTerminalContextMenuTarget } from "./LogsTerminalContextMenu";
import { defaultTerminalName } from "../../utils/terminalIdentity";

export interface LogsTerminalProps {
  /** Identidad estable del terminal (URL). Se usa como payload del drag y
   *  como discriminante del reorden — no depende de la posición. */
  id: TerminalId;
  /** Posición visible del terminal (1-based) dentro del workspace. Se muestra
   *  en `[N]` y en el nombre default; **no** es identidad. */
  index: number;
  /** Nombre custom del terminal (vacío ⇒ default `Terminal N` por posición).
   *  No se toca acá — el consumidor lee de `TerminalIdentity` y lo pasa. */
  name: string;
  /** Commit del nombre nuevo desde la barra de ventana. La normalización
   *  (trim, "" ⇒ default) vive en `paneState.renamePane`. */
  onRename?: (next: string) => void;
  /** Rendear el chrome de ventana arriba de la filter bar. `false` ⇒ variante
   *  embed en `/infraestructura` donde el drawer ya trae header y X, o layout
   *  `tabs` con >1 pane donde la tab bar del workspace cubre identidad y
   *  close. */
  showWindowBar?: boolean;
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
  /** Ausente ⇒ el terminal no se puede cerrar (es el único). */
  onClose?: () => void;
  /** Mover ESTE terminal a otra posición del stack/grid. Ausente ⇒ no hay
   *  drag&drop (embed o único terminal). Firma por ID: el drop-target de UN
   *  terminal recibe el ID del arrastrado y llama `onMove(from, thisId)`. */
  onMove?: (from: TerminalId, to: TerminalId) => void;
  /** Cuántos terminales hay en total, para clampear el destino y saber si el
   *  drag tiene sentido. */
  paneCount?: number;
  /** Overlay global del workspace. El panel usa `filters` para pintar su
   *  barra (el usuario tiene que seguir viendo sus propios filtros) pero
   *  hace la query y el filtrado en vivo con `applyGlobalOverride(filters,
   *  globalOverride)` — así el overlay es un pasaje ortogonal, no una
   *  edición destructiva de los filtros del terminal. */
  globalOverride?: LogsGlobalOverride;
  /** Bindings efectivos de los atajos. Se aplica el `pane`-scope adentro
   *  del panel para poder resolverlos según cuál tenga el foco. */
  shortcuts?: LogsShortcutMap;
  /** Abre el modal de configuración de atajos desde el menú Preferencias. */
  onOpenShortcuts?: () => void;
  /** `embedded` sólo cambia el CTA de "abrir consola completa": desde el
   *  #2250 los filtros viven en la barra del terminal en las dos variantes. */
  variant?: "full" | "embedded";
  /** Sólo embebido; ausente ⇒ no se rendea el CTA. */
  onOpenFullConsole?: () => void;
  /** Otros terminales del workspace (excluye a este). Se usan para armar el
   *  menú contextual "Aplicar rango a …". Ausente ⇒ menú desactivado (embed
   *  o único terminal). */
  otherPanes?: readonly LogsTerminalContextMenuTarget[];
  /** Copiar el rango temporal actual a otros terminales. El pane le pasa el
   *  rango ya resuelto (absolute `since`/`until` como preset `custom`) para
   *  que los targets muestren la MISMA ventana, no una "1 hora" relativa a
   *  su propio ancla. Ausente ⇒ menú contextual desactivado. */
  onApplyRangeToPanes?: (
    targetIds: readonly TerminalId[],
    range: { preset: LogsFiltersState["preset"]; since: string; until: string },
  ) => void;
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
 *  **Identidad por `id`** (URL), posición por `index` (workspace). Cada
 *  instancia tiene su propio `useState<ConsoleState>` y sus propios `useEffect`
 *  → aislamiento por diseño; ningún context ni event bus interno. Al reordenar
 *  la lista de terminales, `key={id}` mantiene esta instancia viva y todo el
 *  estado interno viaja con el contenido.
 *
 *  **No toca el WS**: la conexión, el flush y los topics son de
 *  `LogsWorkspace` (ver el comentario de cabecera de ese archivo).
 *
 *  Agnóstico al contenedor — no rendea `Card`, `Modal`, `Drawer`, `<h1>` ni
 *  botón de cierre. En `/logs` el padre es una `Card`; en `/infraestructura`
 *  es el `InfraDetailDrawer`, que ya trae header y X. */
export function LogsTerminal({
  id, index, name, onRename,
  showWindowBar = true,
  selection, filters, onPatchFilters, view, onPatchView,
  liveLines, lags, wsState, onReconnect,
  splitFraction, onSplitFractionChange, targetBudget,
  isActive = false, onActivate, onClose,
  onMove, paneCount = 1,
  globalOverride,
  shortcuts, onOpenShortcuts,
  variant = "full", onOpenFullConsole,
  otherPanes, onApplyRangeToPanes,
}: LogsTerminalProps) {
  // Nombre efectivo: si no hay custom, se deriva de la posición actual. **No
  // se persiste** — al reordenar, `Terminal 3` pasa a ser `Terminal 1`
  // automáticamente (pero un nombre custom no se toca).
  const effectiveName = name || defaultTerminalName(index);
  /** Filtros que efectivamente van a la query y al filtrado en vivo:
   *  `filters` con el overlay global aplicado por encima. La barra sigue
   *  mostrando `filters` propios — el overlay se ve en la barra global
   *  arriba del workspace, no acá adentro. */
  const effectiveFilters = useMemo(
    () =>
      applyGlobalOverride(
        filters,
        globalOverride ?? EMPTY_LOGS_GLOBAL_OVERRIDE,
      ),
    [filters, globalOverride],
  );
  const overlayActive = globalOverride
    ? globalOverrideIsActive(globalOverride)
    : false;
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
  const boxRef = useRef<HTMLDivElement | null>(null);
  /** Se ilumina el borde cuando estás arrastrando otro terminal por encima:
   *  marca visualmente cuál va a ser el destino. Local del panel — es un
   *  feedback visual, no viaja a URL. */
  const [dropTarget, setDropTarget] = useState(false);
  /** Coordenadas viewport del click derecho sobre el feed (o `null` si el
   *  menú contextual no está abierto). Se abre siempre que haya selección de
   *  líneas: las acciones de copia aplican con un solo terminal, y "aplicar
   *  rango a…" se rendea como sección extra cuando hay otros a los que
   *  apuntar. */
  const [contextMenuAt, setContextMenuAt] = useState<
    { x: number; y: number } | null
  >(null);
  /** Offset "de contexto" alrededor de la selección al aplicar el rango a
   *  otro terminal. Global vía localStorage — cada terminal lee el default
   *  al montar y el menú permite editarlo inline. Los otros terminales
   *  abiertos siguen con SU valor en memoria hasta que reabran el menú:
   *  no vale la pena un event bus para un ajuste que se toca una vez cada
   *  tanto. */
  const [contextOffset, setContextOffset] = useState<LogsContextOffset>(
    readContextOffset,
  );
  const patchContextOffset = (p: Partial<LogsContextOffset>) => {
    setContextOffset((prev) => {
      const next = { ...prev, ...p };
      writeContextOffset(next);
      return next;
    });
  };
  const paused = state.pausedAt !== null;
  const follow = state.detachedAt === null;
  const patch = (p: Partial<ConsoleState>) =>
    setState((prev) => ({ ...prev, ...p }));

  /** Wrapper de `onPatchFilters`: reactivamente delegamos el auto-focus al
   *  `useEffect` de abajo. Este handler queda como pass-through para no
   *  duplicar lógica — la ventaja de tenerlo en el efecto es que también
   *  cubre los patches externos (menú contextual "aplicar rango a…" de
   *  otro terminal, back del browser, deep-link con rango custom nuevo). */
  const handlePatchFilters = (fp: Partial<LogsFiltersState>) => {
    onPatchFilters(fp);
  };

  /** Auto-pausa + foco al final cuando el terminal pasa a mirar un rango
   *  custom con valores o una búsqueda no vacía.
   *
   *  Motivo semántico: quien elige "las 14:00 a 16:00 de ayer" NO está
   *  mirando el tail, está investigando un pasado puntual — hay que congelar
   *  el vivo y llevar los ojos al resultado. Se suelta el detach (`follow=
   *  true` → `detachedAt=null`) y se limpia el corte de "limpiar": el
   *  auto-scroll a `scrollHeight` del feed enfoca la última línea del backfill
   *  nuevo, que es donde razonablemente aparece "lo último que pasó" del tramo.
   *
   *  Reactivo (no dentro de `handlePatchFilters`) porque los patches también
   *  pueden venir de **afuera del terminal**: el menú contextual del click
   *  derecho ("aplicar rango a Terminal X") es el caso motivante. Que la
   *  target haga foco por sí sola cuando entra un nuevo rango es la única
   *  forma consistente sin ampliar la superficie de props.
   *
   *  Auto-pausa es de UNA sola dirección: **no** se despausa al limpiar el
   *  filtro, porque el usuario pudo haber pausado por otro motivo antes o
   *  después. Se despausa manual desde la toolbar. Y sólo dispara en la
   *  **transición** (a través de refs con el estado anterior): sin este
   *  guard, cada re-render con un rango custom ya presente re-pausaría (por
   *  ejemplo al recargar la página con un link custom pegado). */
  const prevFocusInputsRef = useRef({
    preset: filters.preset,
    since: filters.since,
    until: filters.until,
    q: filters.q,
    regex: filters.regex,
  });
  useEffect(() => {
    const prev = prevFocusInputsRef.current;
    const rangeChanged =
      prev.preset !== filters.preset ||
      prev.since !== filters.since ||
      prev.until !== filters.until;
    const searchChanged =
      prev.q !== filters.q || prev.regex !== filters.regex;
    prevFocusInputsRef.current = {
      preset: filters.preset,
      since: filters.since,
      until: filters.until,
      q: filters.q,
      regex: filters.regex,
    };
    if (!rangeChanged && !searchChanged) return;

    const isNarrowRange =
      filters.preset === "custom" &&
      (Boolean(filters.since) || Boolean(filters.until));
    const hasSearch = Boolean(filters.q) || Boolean(filters.regex);
    if (!isNarrowRange && !hasSearch) return;

    setState((s) => ({
      ...s,
      detachedAt: null,
      clearedAt: null,
      pausedAt: s.pausedAt ?? new Date().toISOString(),
    }));
  }, [
    filters.preset,
    filters.since,
    filters.until,
    filters.q,
    filters.regex,
  ]);

  /** Reset de todos los filtros "narrow" del terminal: niveles al default,
   *  logger/búsqueda vaciados, rango al preset por defecto. Además
   *  **despausa** — la pausa la había puesto `handlePatchFilters` justo por
   *  esos filtros, así que limpiarlos sin despausar dejaría al terminal
   *  congelado sin motivo visible. El encuadre (env, sources, textZoom) NO
   *  se toca: son elección de qué terminal es este, no filtros que se
   *  apilan. */
  const handleResetFilters = () => {
    patch({ pausedAt: null });
    onPatchFilters({
      levels: [...DEFAULT_LOG_LEVELS],
      logger: "",
      q: "",
      regex: "",
      preset: "1h",
      since: "",
      until: "",
    });
  };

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
    () => resolveLogsRange(effectiveFilters, state.anchorMs),
    [effectiveFilters, state.anchorMs],
  );

  // Sin fuentes o sin niveles el terminal no pide nada: no hay query que
  // disparar ni topic al que suscribirse, y el feed lo explica. La check va
  // sobre los filtros efectivos, aunque `sources` y `levels` no se sobreescriben
  // desde el overlay global (por ahora).
  const ready = hasSomethingToShow(effectiveFilters);

  const historyQuery = useQuery({
    queryKey: [
      "getBuscarLogs",
      {
        env: effectiveFilters.env,
        targets: queryPlan.targets,
        levels: effectiveFilters.levels,
        logger: effectiveFilters.logger,
        q: effectiveFilters.q,
        regex: effectiveFilters.regex,
        since: range.since ?? "",
        until: range.until ?? "",
        limit: state.limit,
      },
    ],
    queryFn: () =>
      Promise.all(
        queryPlan.targets.map((t) =>
          getBuscarLogs(
            filtersToServerParams(effectiveFilters, t, range, state.limit),
          ),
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
        matchesLiveFilters(l, effectiveFilters) &&
        (cut === null || compareLogTs(l.ts, cut) <= 0),
    );
  }, [liveLines, selection, effectiveFilters, ready, state.pausedAt]);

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

  /** Región (banda del split) donde vive un id. `single` cuando el feed no
   *  está partido: se trata todo como una sola banda y `Shift`+click no tiene
   *  frontera que respetar. */
  const regionOfId = (id: string): FeedRegion => {
    if (state.detachedAt === null) return "single";
    for (const l of split.staticLines) if (l.id === id) return "static";
    for (const l of split.freshLines) if (l.id === id) return "live";
    return "single";
  };

  const handleSelectLine = (
    line: LogLineVM,
    extend: boolean,
    region: FeedRegion,
  ) => {
    // Con el feed partido en dos, extender el rango de la banda estática a la
    // viva (o al revés) fabrica un tramo con todo lo que hay entremedio — que
    // no es lo que el usuario está tocando y arrastra a la copia líneas que
    // no ve. El corte se detecta comparando la región del click con la del
    // ancla; si difieren, el `Shift` degrada a click simple.
    if (extend && state.selection.anchorId !== null) {
      const anchorRegion = regionOfId(state.selection.anchorId);
      if (
        anchorRegion !== "single" &&
        region !== "single" &&
        anchorRegion !== region
      ) {
        patch({ selection: nextSelection(state.selection, line.id, false) });
        return;
      }
    }
    patch({ selection: nextSelection(state.selection, line.id, extend) });
  };

  /** Ref con lo que el listener global necesita ver en cada tick — evita
   *  reinstalar el listener por cambio de `lines`, `picked`, `isActive`,
   *  etc. El listener sí se reinstala cuando cambian los BINDINGS, para
   *  refrescar los `if` de match. */
  const kbdState = useRef({
    lines,
    picked,
    isActive,
    onClose,
    hasSel: hasSelection(state.selection),
    isSingle: paneCount <= 1,
    filters,
    view,
    canLoadMore: false,
    handleFollowChangeTrue: () => {},
    handleTogglePause: () => {},
    handleClear: () => {},
    handleReload: () => {},
    handleOpenShortcuts: undefined as (() => void) | undefined,
  });

  // Chord tracker (armado de la primera tecla). Fuera del state: nadie
  // rendea con esto.
  const chordArmedRef = useRef<{ key: string; at: number } | null>(null);

  // Actions dispararbles desde el matcher. Cada una preserva sus
  // pre-condiciones (menú abierto, texto marcado, foco en pane).
  const dispatchAction = (id: string): boolean => {
    const s = kbdState.current;
    switch (id) {
      case "copySelection": {
        // Con texto marcado a mano gana la copia nativa: el usuario pidió
        // ESE pedazo, no las filas enteras.
        if (window.getSelection()?.toString()) return false;
        if (s.picked.length === 0) return false;
        void navigator.clipboard.writeText(formatLogLinesAsText(s.picked));
        return true;
      }
      case "copyJson": {
        if (window.getSelection()?.toString()) return false;
        if (s.picked.length === 0) return false;
        void navigator.clipboard.writeText(formatLogLinesAsJson(s.picked));
        return true;
      }
      case "selectAll": {
        if (s.lines.length === 0) return false;
        patch({ selection: selectAll(s.lines) });
        return true;
      }
      case "closeTerminal": {
        if (!s.onClose) return false;
        s.onClose();
        return true;
      }
      case "togglePause": {
        s.handleTogglePause();
        return true;
      }
      case "jumpToBottom": {
        s.handleFollowChangeTrue();
        return true;
      }
      case "clearTerminal": {
        s.handleClear();
        return true;
      }
      case "reloadHistory": {
        s.handleReload();
        return true;
      }
      default:
        return false;
    }
  };

  useEffect(() => {
    // Sin bindings (embed, o config vacía) no hay nada que escuchar.
    if (!shortcuts) return;
    const onKey = (e: KeyboardEvent) => {
      // Un menú abierto se lleva el Escape (lo cierra `MenuBar`) y cualquier
      // otra tecla se está dirigiendo al menú, no al pane.
      if (document.querySelector("[data-logs-menu]")) return;

      // Los atajos scope=pane sólo responden en el terminal con foco. Con un
      // solo terminal no hay ambigüedad y `isActive` es false — pero igual
      // hay que responder, porque el usuario sólo tiene ESE terminal.
      const s = kbdState.current;
      const paneCanReceive = s.isSingle || s.isActive;

      const target = e.target as HTMLElement | null;
      const inInput = Boolean(
        target?.closest("input, textarea, [contenteditable='true']"),
      );

      const part = eventToBinding(e);
      if (!part) return;

      // Chord: si hay una primera tecla armada y la segunda llega a tiempo,
      // formamos el binding `A B`. Sino, `part` solo.
      const now =
        typeof performance !== "undefined" ? performance.now() : Date.now();
      const armed = chordArmedRef.current;
      const chord =
        armed && now - armed.at < 700 ? `${armed.key} ${part}` : null;

      // Encontrar el shortcut que matchea. Priorizamos chord sobre single —
      // sino, la primera tecla dispararía la acción del single-binding y el
      // chord nunca completaría.
      const tryFire = (candidate: string): boolean => {
        for (const id of Object.keys(shortcuts) as (keyof LogsShortcutMap)[]) {
          const binding = shortcuts[id];
          if (!binding || binding !== candidate) continue;
          // `selectAll` y `copySelection`/`copyJson` no deben pisar el
          // Ctrl+A / Ctrl+C nativo dentro de un input: si el usuario está
          // escribiendo, pertenece al input.
          if (
            inInput &&
            (id === "selectAll" || id === "copySelection" || id === "copyJson")
          ) {
            continue;
          }
          if (!paneCanReceive) continue;
          const handled = dispatchAction(id as string);
          if (handled) {
            e.preventDefault();
            e.stopPropagation();
            chordArmedRef.current = null;
            return true;
          }
        }
        return false;
      };

      if (chord && tryFire(chord)) return;
      if (tryFire(part)) return;

      // Ninguna acción matcheó. ¿Alguna esperando este `part` como primera
      // tecla de un chord? Si sí, armamos.
      const isFirstOfChord = Object.values(shortcuts).some((b) => {
        const parts = parseBinding(b);
        return parts.length === 2 && parts[0] === part;
      });

      if (isFirstOfChord && paneCanReceive) {
        // Caso especial: el chord `Escape …` sigue haciendo lo del Esc
        // "clear selection" en la primera tecla — es el patrón heredado de
        // #2250 y evita que rebindear a `Escape Escape` pierda ese gesto.
        if (part === "Escape" && s.hasSel && !inInput) {
          e.preventDefault();
          patch({ selection: EMPTY_LINE_SELECTION });
        }
        chordArmedRef.current = { key: part, at: now };
        return;
      }

      chordArmedRef.current = null;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shortcuts]);

  // ---- Render -------------------------------------------------------------

  /** El gesto de scroll y el botón de la toolbar escriben el MISMO estado
   *  (decisión #14 del `_VIEW.md`), ahora en forma de corte. */
  const handleFollowChange = (next: boolean) =>
    patch({ detachedAt: next ? null : new Date().toISOString() });
  const handleTogglePause = () =>
    patch({ pausedAt: paused ? null : new Date().toISOString() });
  const handleClear = () =>
    patch({ clearedAt: new Date().toISOString() });
  const handleReload = () =>
    patch({ anchorMs: Date.now(), limit: PAGE_SIZE, clearedAt: null });

  // Refrescamos las refs para el listener global de shortcuts en cada render
  // — sin esto, `dispatchAction` vería una snapshot vieja de `lines`,
  // `picked`, `hasSel`, etc.
  kbdState.current = {
    lines,
    picked,
    isActive,
    onClose,
    hasSel: hasSelection(state.selection),
    isSingle: paneCount <= 1,
    filters,
    view,
    canLoadMore: backfill.length >= state.limit && state.limit < MAX_LIMIT,
    handleFollowChangeTrue: () => handleFollowChange(true),
    handleTogglePause,
    handleClear,
    handleReload,
    handleOpenShortcuts: onOpenShortcuts,
  };

  const freshCount = split.freshLines.length;
  // Partir sólo tiene sentido si hay vivo produciendo: con `live=0` o en
  // pausa, scrollear es scrollear y nada más.
  const showSplit =
    state.detachedAt !== null && view.live && !paused && freshCount > 0;

  const canLoadMore =
    backfill.length >= state.limit && state.limit < MAX_LIMIT;

  const selectionActive = hasSelection(state.selection);
  const rangeTargets = otherPanes && onApplyRangeToPanes ? otherPanes : [];

  /** Ts min/max de las líneas seleccionadas. `picked` viene en orden de
   *  pantalla; la lista visible no está garantizada estrictamente
   *  monotónica (merge de dos streams), así que resolvemos con string
   *  compare — ISO comparable lexicográfico. `null` si no hay selección. */
  const selectionTsRange = useMemo(() => {
    if (picked.length === 0) return null;
    let minTs = picked[0].ts;
    let maxTs = picked[0].ts;
    for (const l of picked) {
      if (l.ts < minTs) minTs = l.ts;
      if (l.ts > maxTs) maxTs = l.ts;
    }
    return { since: minTs, until: maxTs };
  }, [picked]);

  /** Rango base a copiar al target: si hay selección, sus ts min/max; si no
   *  (fallback defensivo — el menú no se abre sin selección), el rango de
   *  filtro del terminal. Al widenearlo con el offset, este es el `since` y
   *  `until` que se resuelven contra el ANCLA del terminal fuente — mandar
   *  como custom evita que el target interprete un preset relativo ("1h")
   *  contra SU ancla y muestre otra ventana. */
  const baseContextRange = selectionTsRange ?? {
    since: range.since ?? "",
    until: range.until ?? "",
  };

  /** Rango final que se aplicará al target: base + offset. También alimenta
   *  el preview en el header del menú, para que el usuario lea antes de
   *  clickear qué ventana va a abrir. */
  const widenedContextRange = useMemo(
    () =>
      applyContextOffset(
        baseContextRange.since,
        baseContextRange.until,
        contextOffset,
      ),
    [baseContextRange.since, baseContextRange.until, contextOffset],
  );

  const applyContextRange = () => {
    if (!onApplyRangeToPanes) return null;
    return {
      preset: "custom" as const,
      since: widenedContextRange.since,
      until: widenedContextRange.until,
    };
  };

  const handleFeedContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    // Sin selección de líneas no hay nada para ofrecer que el menú nativo no
    // dé mejor (buscar en la web, guardar como…, inspeccionar): lo dejamos
    // pasar. Con selección tomamos siempre el gesto — al menos "Copiar" tiene
    // sentido, y "aplicar rango a…" se agrega si hay a quién.
    if (!selectionActive) return;
    e.preventDefault();
    setContextMenuAt({ x: e.clientX, y: e.clientY });
  };

  const handleApplyRangeToTarget = (target: TerminalId | "all") => {
    const toApply = applyContextRange();
    if (!toApply || !onApplyRangeToPanes || rangeTargets.length === 0) return;
    const ids =
      target === "all"
        ? rangeTargets.map((t) => t.id)
        : [target];
    if (ids.length === 0) return;
    onApplyRangeToPanes(ids, toApply);
  };

  /** Copia desde el menú contextual: a diferencia de los shortcuts
   *  (`dispatchAction`), acá NO cedemos a la selección nativa de texto —
   *  el usuario acaba de elegir explícitamente "copiar la selección de
   *  filas" haciendo click en el ítem del menú. */
  const handleContextCopyText = () => {
    if (picked.length === 0) return;
    void navigator.clipboard.writeText(formatLogLinesAsText(picked));
  };
  const handleContextCopyJson = () => {
    if (picked.length === 0) return;
    void navigator.clipboard.writeText(formatLogLinesAsJson(picked));
  };

  /** Preview del rango base (selección, sin offset) — para el header
   *  "SELECCIÓN" del menú. Con selección devuelve `HH:MM:SS.SSS →
   *  HH:MM:SS.SSS`; sin selección cae al label del rango de filtro. */
  const contextBaseRangeLabel = selectionTsRange
    ? formatTsRange(selectionTsRange.since, selectionTsRange.until)
    : rangeLabel(range, effectiveFilters.preset);
  /** Preview del rango final (base + offset) — para el header "APLICAR
   *  RANGO TEMPORAL A" del menú, para que el usuario lea antes de
   *  clickear qué ventana se va a abrir. */
  const contextResolvedRangeLabel = selectionTsRange
    ? formatTsRange(widenedContextRange.since, widenedContextRange.until)
    : rangeLabel(range, effectiveFilters.preset);

  // Sin fuentes o sin niveles el terminal no está vacío por falta de datos:
  // está esperando que le digan qué mirar, y el copy lo dice con ese verbo.
  const emptyLabel =
    missingSelectionLabel(effectiveFilters) ??
    "No hay logs para estos filtros en la ventana elegida. Probá ampliar el rango o marcar más niveles.";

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
      // Drop target del reorden: aceptamos si el payload trae un índice de
      // otro terminal. El `dragover` DEBE `preventDefault` para habilitar el
      // drop; sin eso el browser lo cancela en silencio y el `onDrop` no
      // dispara. Con un solo terminal no hay a quién mover, así que no se
      // instala.
      onDragOver={
        onMove
          ? (e) => {
              const raw = e.dataTransfer.types.includes("text/plain");
              if (!raw) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              if (!dropTarget) setDropTarget(true);
            }
          : undefined
      }
      onDragLeave={
        onMove
          ? (e) => {
              // El `dragleave` dispara también al pasar entre hijos del panel:
              // sólo apagamos el highlight cuando salimos DEL panel entero.
              if (!(e.currentTarget as HTMLElement).contains(
                e.relatedTarget as Node | null,
              )) {
                setDropTarget(false);
              }
            }
          : undefined
      }
      onDrop={
        onMove
          ? (e) => {
              e.preventDefault();
              setDropTarget(false);
              const from = e.dataTransfer.getData("text/plain");
              // Payload vacío o el propio terminal: no hay nada que mover.
              if (!from || from === id) return;
              onMove(from, id);
            }
          : undefined
      }
      // El borde vive siempre — transparente cuando no hay drop — para que
      // el highlight de drop no mueva 1px el layout de los otros. El foco lo
      // señala la barra de ventana con su fondo, así que el outer no marca
      // active para no duplicar la señal.
      className={`flex flex-col h-full min-h-0 min-w-0 rounded-md border ${
        dropTarget
          ? "border-primary border-dashed bg-primary-50/30"
          : "border-transparent"
      }`}
    >
      {showWindowBar && (
        <LogsTerminalWindowBar
          id={id}
          index={index}
          name={effectiveName}
          onRename={onRename ?? (() => {})}
          paneCount={paneCount}
          onClose={onClose}
          isActive={isActive}
          onActivate={onActivate}
          canDrag={!!onMove}
        />
      )}

      <div className="flex-1 min-h-0 flex flex-col gap-2 pt-2">
      <LogsFilterBar
        overlayActive={overlayActive}
        filters={filters}
        onPatch={handlePatchFilters}
        onResetFilters={handleResetFilters}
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
            onReload={handleReload}
            isFetching={historyQuery.isFetching}
            onClear={handleClear}
            onDownload={() =>
              downloadLogs(lines, downloadContext(effectiveFilters, selection))
            }
            canDownload={lines.length > 0}
            onOpenShortcuts={onOpenShortcuts}
          />
        }
        actions={
      <LogsToolbar
        live={view.live}
        paused={paused}
        onToggleLive={() => {
          const nextLive = !view.live;
          onPatchView({ live: nextLive });
          // Enganchar live con el pane pausado no muestra líneas nuevas: la
          // pausa la pudo haber puesto un filtro anterior (auto-pause) y el
          // usuario que clickea "en vivo" espera ver el tail flowing, no
          // seguir mirando lo congelado. Al **desenganchar** no se toca la
          // pausa — quien pause y desconecte tiene motivo para dejarlo así.
          if (nextLive && paused) patch({ pausedAt: null });
        }}
        onTogglePause={handleTogglePause}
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

      {/* Wrapper con `onContextMenu` para el menú de acciones sobre la
          selección: se abre cuando hay líneas seleccionadas por rango — trae
          copiar (texto + JSON crudo) y, si hay otros terminales, "aplicar
          rango a…". Sin selección cae el menú nativo del navegador. */}
      <div
        className="flex-1 min-h-0 min-w-0 flex flex-col"
        onContextMenu={handleFeedContextMenu}
      >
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
      </div>

      <LogsStatusBar
        lineCount={lines.length}
        rangeLabel={rangeLabel(range, effectiveFilters.preset)}
        levels={effectiveFilters.levels}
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

      {/* Menú contextual de la selección: click derecho sobre el feed con
          líneas seleccionadas. Portalizado al body (trampa K del `_VIEW.md`
          §5) — un panel `absolute` quedaría recortado por el
          `overflow-hidden` del `CardBody`. */}
      <LogsTerminalContextMenu
        at={contextMenuAt}
        onClose={() => setContextMenuAt(null)}
        selectionCount={picked.length}
        selectionRangeLabel={contextBaseRangeLabel}
        onCopyText={handleContextCopyText}
        onCopyJson={handleContextCopyJson}
        copyTextBinding={shortcuts?.copySelection}
        copyJsonBinding={shortcuts?.copyJson}
        targets={rangeTargets}
        resolvedRangeLabel={contextResolvedRangeLabel}
        offset={contextOffset}
        onOffsetChange={patchContextOffset}
        onApply={handleApplyRangeToTarget}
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

/** Rango puntual (dos ISOs), formato con hora completa para el menú
 *  contextual — cuando el offset son 5s, el `dd/mm` del `rangeLabel` no
 *  alcanza para ver el cambio. */
function formatTsRange(sinceIso: string, untilIso: string): string {
  if (!sinceIso && !untilIso) return "—";
  if (sinceIso && untilIso) {
    const sameDay = formatLogDay(sinceIso) === formatLogDay(untilIso);
    return sameDay
      ? `${formatLogTime(sinceIso)} → ${formatLogTime(untilIso)}`
      : `${formatLogDay(sinceIso)} ${formatLogTime(sinceIso)} → ${formatLogDay(untilIso)} ${formatLogTime(untilIso)}`;
  }
  if (sinceIso) return `Desde ${formatLogTime(sinceIso)}`;
  return `Hasta ${formatLogTime(untilIso)}`;
}
