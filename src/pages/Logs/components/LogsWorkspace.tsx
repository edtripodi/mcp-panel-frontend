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
import { effectiveTerminalName, targetBudget } from "../utils/paneState";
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
import { LogsTabBar } from "./LogsTabBar";

export interface LogsWorkspaceProps {
  /** Un terminal por entrada, con identidad estable (`id`). El orden de la
   *  lista es el posicional visible. */
  panes: readonly TerminalIdentity[];
  onPatchPane: (id: TerminalId, patch: Partial<LogsFiltersState>) => void;
  /** Bulk apply del mismo patch a varios panes — el menú contextual "aplicar
   *  rango a todas las terminales" lo necesita en UNA sola call porque
   *  `setSp((prev) => …)` de react-router captura el `searchParams` del
   *  render actual y N llamadas seguidas en el mismo tick sólo persistirían
   *  la última. Ausente ⇒ el bulk no funciona (falla silenciosamente al
   *  primer target). */
  onApplyRangeToPanes?: (
    targetIds: readonly TerminalId[],
    rangePatch: Partial<LogsFiltersState>,
  ) => void;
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
  panes, onPatchPane, onApplyRangeToPanes, view, onPatchView,
  onRemovePane, onMovePane, onRenamePane,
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

      {/* Tab bar sólo cuando `layout=tabs` y hay más de un terminal: con uno
          solo, la tab bar mostraría una única tab (ruido). El chrome per-pane
          (WindowBar) también se apaga en ese caso: la tab bar ya provee las
          acciones (activar, cerrar, renombrar, drag). */}
      {view.layout === "tabs" && panes.length > 1 && (
        <LogsTabBar
          panes={panes}
          activeId={activePane ?? panes[0].id}
          onActivate={(id) => setActivePane(id)}
          onClose={onRemovePane ?? (() => {})}
          onRename={onRenamePane ?? (() => {})}
          onMove={onMovePane}
          onAdd={onAddPane}
        />
      )}

      <LogsPaneGrid
        layout={view.layout}
        activeId={activePane ?? (panes[0]?.id ?? null)}
        gridCol={layout.gridCol}
        onGridColChange={(gridCol) => setLayout((prev) => ({ ...prev, gridCol }))}
        gridRow={layout.gridRow}
        onGridRowChange={(gridRow) => setLayout((prev) => ({ ...prev, gridRow }))}
        panes={panes.map((pane, index) => ({
          id: pane.id,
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
            // El embed (drawer de infra) no rendea el chrome: el drawer ya
            // trae header y X, y la barra de ventana sería redundante.
            // En `tabs` con >1 pane el chrome también se apaga: la tab bar
            // arriba ya provee identidad, close, rename y drag.
            showWindowBar={
              variant !== "embedded"
              && !(view.layout === "tabs" && panes.length > 1)
            }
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
            // Menú contextual "aplicar rango a otro terminal": derivamos la
            // lista de otros terminales por pane (con nombre efectivo) y una
            // callback bulk que patchea `preset/since/until` en cada target.
            // Con un solo terminal no hay destino y el menú no se abre.
            //
            // Usamos `onApplyRangeToPanes` (bulk en UNA call) y NO un
            // `for … onPatchPane` local: react-router hace closure sobre
            // `searchParams` y N llamadas seguidas sólo persistirían la
            // última — bug del "aplicar a todas las terminales".
            otherPanes={otherPanesFor(panes, pane.id)}
            onApplyRangeToPanes={onApplyRangeToPanes}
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

/** Lista de otros terminales (con nombre efectivo), para el menú contextual
 *  "aplicar rango a…". Se computa una vez por pane en el render — con techo
 *  de 4 terminales, el costo es despreciable. */
function otherPanesFor(
  panes: readonly TerminalIdentity[],
  selfId: TerminalId,
): { id: TerminalId; name: string }[] {
  const out: { id: TerminalId; name: string }[] = [];
  panes.forEach((p, i) => {
    if (p.id === selfId) return;
    out.push({ id: p.id, name: effectiveTerminalName(p, i) });
  });
  return out;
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
