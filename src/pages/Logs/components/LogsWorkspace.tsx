import {
  useEffect, useMemo, useRef, useState, useSyncExternalStore,
} from "react";
import { logsWs, type LogsWsPayload } from "../../../api/logsWsClient";
import type { LogEnv } from "../../../api/types";
import { getAccessToken } from "../../../auth/token";
import type {
  LogsFiltersState,
  LogsGlobalOverride,
  LogsViewState,
} from "../types/filters";
import type { LogLineVM } from "../types/logLine";
import type { LogsLagMark } from "../types/logsWs";
import type { TerminalId, TerminalIdentity } from "../types/terminal";
import {
  readLogsLayout, writeLogsLayout, type LogsLayout,
} from "../utils/layoutStorage";
import { compareLogTs } from "../utils/mergeLogLines";
import { targetBudget } from "../utils/paneState";
import {
  eventToBinding,
  readShortcuts,
  writeShortcuts,
  type LogsShortcutMap,
} from "../utils/shortcuts";
import { topicsForSelection } from "../utils/topicsForSelection";
import { LogsTerminal } from "./LogsTerminal/LogsTerminal";
import { LogsPaneGrid } from "./LogsPaneGrid";
import { LogsShortcutsModal } from "./LogsShortcutsModal";

export interface LogsWorkspaceProps {
  /** Un terminal por entrada, con identidad estable (`id`). El orden de la
   *  lista es el posicional visible. */
  panes: readonly TerminalIdentity[];
  onPatchPane: (id: TerminalId, patch: Partial<LogsFiltersState>) => void;
  view: LogsViewState;
  onPatchView: (patch: Partial<LogsViewState>) => void;
  /** Cerrar un terminal. Ausente ⇒ no se puede cerrar (el embed tiene uno
   *  solo y cerrarlo dejaría el drawer vacío). */
  onRemovePane?: (id: TerminalId) => void;
  /** Mover el terminal `from` a la posición del `to`. Ausente ⇒ el embed no
   *  lo ofrece (tiene un solo terminal). */
  onMovePane?: (from: TerminalId, to: TerminalId) => void;
  /** Renombrar. Ausente ⇒ el nombre queda en modo display. */
  onRenamePane?: (id: TerminalId, name: string) => void;
  /** Set/unset del flag `minimized` de un terminal. Ausente ⇒ el botón queda
   *  deshabilitado en la barra de ventana. */
  onToggleMinimizePane?: (id: TerminalId, minimized: boolean) => void;
  /** Overlay global: pisa por-terminal los campos elegidos en su barra
   *  global. Sin override activo cada terminal usa sus propios filtros. */
  globalOverride?: LogsGlobalOverride;
  /** Abrir un terminal desde el shortcut `addTerminal`. Ausente ⇒ el embed
   *  no ofrece esa acción. */
  onAddPane?: () => void;
  variant?: "full" | "embedded";
  /** Sólo embebido; ausente ⇒ no se rendea el CTA. */
  onOpenFullConsole?: () => void;
}

/** Cada cuánto se vuelca el buffer del WS al estado. Un `setState` por línea
 *  repintaría la consola ~27 veces por segundo. */
const FLUSH_MS = 250;
/** Techo del ring del vivo compartido por todos los panes. */
const LIVE_CAP = 5000;
const LAG_CAP = 50;

/** La unión ya trae los comodines de entorno expandidos, así que el fallback
 *  por entorno de `topicsForSelection` no se usa. */
const NO_ENVS: readonly LogEnv[] = [];

interface LiveBuffer {
  lines: LogLineVM[];
  lags: LogsLagMark[];
}

/** Dueño del bus de eventos y de la grilla de terminales.
 *
 *  `logsWs` es un singleton module-level con `setTopics()` global: con N
 *  paneles montados los N se pisarían la suscripción y ganaría el último. Por
 *  eso la conexión vive acá arriba — se calcula la **unión** de topics de
 *  todos los panes, se hace **un solo flush** sobre **un solo ring buffer**, y
 *  cada pane deriva su vista con `matchesSelection` + `matchesLiveFilters`.
 *
 *  De paso cierra un bug latente: `/logs` y el drawer `logs:` de
 *  `/infraestructura` podían abrir la conexión los dos a la vez. */
export function LogsWorkspace({
  panes, onPatchPane, view, onPatchView, onRemovePane, onMovePane,
  onRenamePane, onToggleMinimizePane,
  globalOverride, onAddPane, variant = "full", onOpenFullConsole,
}: LogsWorkspaceProps) {
  /** Bindings del usuario. Semilla desde localStorage; el modal escribe con
   *  `onChange` y persistimos en el mismo `setShortcuts`. Sin persistencia
   *  quedaría un roundtrip por render con `writeShortcuts` en cada patch. */
  const [shortcuts, setShortcutsState] = useState<LogsShortcutMap>(
    readShortcuts,
  );
  const setShortcuts = (next: LogsShortcutMap) => {
    setShortcutsState(next);
    writeShortcuts(next);
  };
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [live, setLive] = useState<LiveBuffer>({ lines: [], lags: [] });
  /** Terminal con el foco, por `TerminalId`. Lo toma el click en cualquier
   *  parte del terminal y es lo que decide a quién le habla `Esc Esc`. Es
   *  estado del workspace y no de la URL: quién está "parado" en qué terminal
   *  es de esta sesión, no de la vista que se comparte.
   *
   *  Se resuelve en render en vez de sincronizar por efecto al cerrar: si se
   *  cierra el activo, el foco cae al primero que quede sin trabajo extra. */
  const [activePaneRaw, setActivePane] = useState<TerminalId | null>(null);
  const activePane: TerminalId | null =
    activePaneRaw && panes.some((p) => p.id === activePaneRaw)
      ? activePaneRaw
      : panes[0]?.id ?? null;
  const wsState = useSyncExternalStore(logsWs.subscribe, logsWs.getState);
  const pendingRef = useRef<LogsWsPayload[]>([]);

  // Las fracciones del layout son de quien mira, no de la vista compartida:
  // van a localStorage y no a la URL (decisión #13 del `_VIEW.md`).
  const [layout, setLayout] = useState<LogsLayout>(readLogsLayout);

  // Persistir con delay: un arrastre emite ~60 cambios por segundo y cada
  // uno sería una escritura sincrónica al storage. El cleanup coalesce.
  useEffect(() => {
    const timer = window.setTimeout(() => writeLogsLayout(layout), 400);
    return () => window.clearTimeout(timer);
  }, [layout]);

  // Un terminal sin selección **no aporta topics**: desde el #2250 vacío es
  // "todavía no elegiste", no "todo el entorno". Suscribir el comodín por él
  // traería al buffer líneas que ningún terminal va a mostrar.
  const unionSelection = useMemo(() => {
    const out = new Set<string>();
    for (const pane of panes) {
      for (const key of pane.filters.sources) out.add(key);
    }
    return [...out];
  }, [panes]);

  const topicsPlan = useMemo(
    () => topicsForSelection(unionSelection, NO_ENVS),
    [unionSelection],
  );

  // Presupuesto de requests del histórico repartido: con cuatro terminales a
  // 12 targets cada uno serían hasta 48 requests paralelos por refresh.
  const budget = targetBudget(panes.length);

  useEffect(() => {
    if (!view.live) {
      logsWs.disconnect();
      return;
    }
    logsWs.connect(getAccessToken);
    const off = logsWs.onEvent((payload) => {
      pendingRef.current.push(payload);
      // Sin límite, una ráfaga larga con tráfico alto crece sin techo.
      if (pendingRef.current.length > LIVE_CAP) {
        pendingRef.current = pendingRef.current.slice(-LIVE_CAP);
      }
    });
    // El flush NO mira la pausa de ningún pane: la pausa es por terminal y se
    // resuelve derivando la vista contra `pausedAt`, no cortando el volcado
    // compartido (cortarlo dejaría sin líneas a los otros tres).
    const timer = window.setInterval(() => {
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

  // Una sola llamada para todos los panes.
  useEffect(() => {
    if (!view.live) return;
    logsWs.setTopics(topicsPlan.topics);
  }, [view.live, topicsPlan.topics]);

  // Atajos WORKSPACE-scoped: los que no tienen "dueño" en un terminal
  // (agregar, cambiar de foco, toggle vivo). Los pane-scoped se resuelven
  // adentro de cada `LogsConsolePanel` — así no depende de que el foco DOM
  // esté en un input externo al pane.
  const wsStateRef = useRef({ panes, view, activePane, onAddPane, onPatchView });
  wsStateRef.current = { panes, view, activePane, onAddPane, onPatchView };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // No pisar el typing en formularios/inputs del panel — un `Ctrl+T`
      // sería lo mismo que otra tecla y el usuario probablemente esté
      // apuntando a otra cosa.
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable='true']")) return;
      const part = eventToBinding(e);
      if (!part) return;
      const s = wsStateRef.current;

      if (shortcuts.addTerminal && part === shortcuts.addTerminal && s.onAddPane) {
        e.preventDefault();
        s.onAddPane();
        return;
      }
      if (shortcuts.toggleLive && part === shortcuts.toggleLive) {
        e.preventDefault();
        s.onPatchView({ live: !s.view.live });
        return;
      }
      if (
        shortcuts.focusNextTerminal &&
        part === shortcuts.focusNextTerminal &&
        s.panes.length > 1
      ) {
        e.preventDefault();
        setActivePane((cur) => rotateActive(s.panes, cur, +1));
        return;
      }
      if (
        shortcuts.focusPrevTerminal &&
        part === shortcuts.focusPrevTerminal &&
        s.panes.length > 1
      ) {
        e.preventDefault();
        setActivePane((cur) => rotateActive(s.panes, cur, -1));
        return;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    shortcuts.addTerminal,
    shortcuts.toggleLive,
    shortcuts.focusNextTerminal,
    shortcuts.focusPrevTerminal,
  ]);

  return (
    <div className="flex flex-col h-full min-h-0 gap-2">
      {/* El techo de topics es del bus, no de un terminal: el aviso vive
          donde se calcula la unión. */}
      {topicsPlan.dropped > 0 && view.live && (
        <div className="bg-warning-50 border border-warning-200 rounded-md p-2 text-xs text-warning">
          El bus acepta hasta 50 canales por conexión: {topicsPlan.dropped}{" "}
          quedaron sin suscribir. Acotá la selección para verlos en vivo.
        </div>
      )}

      <LogsPaneGrid
        layout={view.layout}
        zoomedId={view.zoom}
        stackRows={layout.stackRows}
        onStackRowsChange={(stackRows) =>
          setLayout((prev) => ({ ...prev, stackRows }))
        }
        gridCol={layout.gridCol}
        onGridColChange={(gridCol) => setLayout((prev) => ({ ...prev, gridCol }))}
        gridRow={layout.gridRow}
        onGridRowChange={(gridRow) => setLayout((prev) => ({ ...prev, gridRow }))}
        panes={panes.map((pane, index) => ({
          id: pane.id,
          minimized: pane.minimized,
          // `key={pane.id}` — la identidad estable es la que garantiza que
          // reordenar (`movePane`) no destruya el estado interno del terminal
          // (histórico cargado, `pausedAt`, selección de líneas). Sin esto,
          // React reconcilia por índice y el contenido "salta" al slot vacío.
          node: (
          <LogsTerminal
            key={pane.id}
            id={pane.id}
            index={index + 1}
            name={pane.name}
            onRename={
              onRenamePane ? (next) => onRenamePane(pane.id, next) : undefined
            }
            minimized={pane.minimized}
            onToggleMinimize={
              onToggleMinimizePane
                ? () => onToggleMinimizePane(pane.id, !pane.minimized)
                : undefined
            }
            // El embed (drawer de infra) no rendea el chrome: el drawer ya
            // trae header y X, y la barra de ventana sería redundante.
            showWindowBar={variant !== "embedded"}
            selection={pane.filters.sources}
            filters={pane.filters}
            onPatchFilters={(patch) => onPatchPane(pane.id, patch)}
            view={view}
            onPatchView={onPatchView}
            liveLines={live.lines}
            lags={live.lags}
            wsState={wsState}
            onReconnect={() => logsWs.connect(getAccessToken)}
            splitFraction={layout.split}
            onSplitFractionChange={(split) =>
              setLayout((prev) => ({ ...prev, split }))
            }
            targetBudget={budget}
            // Con un solo terminal no hay ambigüedad que resolver, así que no
            // se marca nada: el borde de foco sería ruido permanente.
            isActive={panes.length > 1 && activePane === pane.id}
            onActivate={() => setActivePane(pane.id)}
            isZoomed={view.zoom === pane.id}
            // Colapsado: otro terminal está maximizado. El componente sigue
            // MONTADO (si se desmontara perdería su histórico cargado, su
            // selección y su corte de "limpiar") y rendea sólo su rail.
            isCollapsed={view.zoom !== "" && view.zoom !== pane.id}
            onToggleZoom={() =>
              onPatchView({ zoom: view.zoom === pane.id ? "" : pane.id })
            }
            onClose={
              onRemovePane && panes.length > 1
                ? () => onRemovePane(pane.id)
                : undefined
            }
            onMove={panes.length > 1 ? onMovePane : undefined}
            paneCount={panes.length}
            globalOverride={globalOverride}
            shortcuts={shortcuts}
            onOpenShortcuts={() => setShortcutsModalOpen(true)}
            variant={variant}
            onOpenFullConsole={onOpenFullConsole}
          />
          ),
        }))}
      />

      <LogsShortcutsModal
        isOpen={shortcutsModalOpen}
        onClose={() => setShortcutsModalOpen(false)}
        value={shortcuts}
        onChange={setShortcuts}
      />
    </div>
  );
}

/** Rotación circular del foco por `id`. Con la selección `null` (o si el ID
 *  actual ya no existe), arranca del primero. Si sólo hay un terminal, el
 *  foco se queda quieto. */
function rotateActive(
  panes: readonly TerminalIdentity[],
  current: TerminalId | null,
  step: 1 | -1,
): TerminalId | null {
  if (panes.length === 0) return null;
  const idx = current ? panes.findIndex((p) => p.id === current) : -1;
  if (idx === -1) return panes[0].id;
  const next = (idx + step + panes.length) % panes.length;
  return panes[next].id;
}

/** Vuelca un lote del WS al buffer. El orden se garantiza DENTRO de cada
 *  topic, no entre topics: se ordena el lote por `ts` y se anexa — la ventana
 *  de reordenamiento es la del flush (250ms), que es exactamente lo que el
 *  contrato permite prometer. */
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
