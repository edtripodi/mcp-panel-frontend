import {
  useEffect, useMemo, useRef, useState, useSyncExternalStore,
} from "react";
import { logsWs, type LogsWsPayload } from "../../../api/logsWsClient";
import type { LogEnv } from "../../../api/types";
import { getAccessToken } from "../../../auth/token";
import type { LogsFiltersState, LogsViewState } from "../types/filters";
import type { LogLineVM } from "../types/logLine";
import type { LogsLagMark } from "../types/logsWs";
import {
  readLogsLayout, writeLogsLayout, type LogsLayout,
} from "../utils/layoutStorage";
import { compareLogTs } from "../utils/mergeLogLines";
import { targetBudget } from "../utils/paneState";
import { topicsForSelection } from "../utils/topicsForSelection";
import { LogsConsolePanel } from "./LogsConsolePanel";
import { LogsPaneGrid } from "./LogsPaneGrid";

export interface LogsWorkspaceProps {
  /** Un juego de filtros por terminal, en orden. El índice + 1 es el número
   *  visible y el sufijo de sus params en la URL. */
  panes: readonly LogsFiltersState[];
  onPatchPane: (paneId: number, patch: Partial<LogsFiltersState>) => void;
  view: LogsViewState;
  onPatchView: (patch: Partial<LogsViewState>) => void;
  /** Cerrar un terminal. Ausente ⇒ no se puede cerrar (el embed tiene uno
   *  solo y cerrarlo dejaría el drawer vacío). */
  onRemovePane?: (paneId: number) => void;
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
  panes, onPatchPane, view, onPatchView, onRemovePane,
  variant = "full", onOpenFullConsole,
}: LogsWorkspaceProps) {
  const [live, setLive] = useState<LiveBuffer>({ lines: [], lags: [] });
  /** Terminal con el foco (1-based). Lo toma el click en cualquier parte del
   *  terminal y es lo que decide a quién le habla `Esc Esc`. Es estado del
   *  workspace y no de la URL: quién está "parado" en qué terminal es de esta
   *  sesión, no de la vista que se comparte.
   *
   *  Se clampea en render en vez de recalcularse al cerrar: si se cierra el
   *  activo, el foco cae al último que quedó sin un efecto de sincronización. */
  const [activePaneRaw, setActivePane] = useState(1);
  const activePane = Math.min(activePaneRaw, panes.length);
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
      for (const key of pane.sources) out.add(key);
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
        zoom={view.zoom}
        stackRows={layout.stackRows}
        onStackRowsChange={(stackRows) =>
          setLayout((prev) => ({ ...prev, stackRows }))
        }
        gridCol={layout.gridCol}
        onGridColChange={(gridCol) => setLayout((prev) => ({ ...prev, gridCol }))}
        gridRow={layout.gridRow}
        onGridRowChange={(gridRow) => setLayout((prev) => ({ ...prev, gridRow }))}
        panes={panes.map((pane, index) => (
          <LogsConsolePanel
            key={index}
            index={index + 1}
            selection={pane.sources}
            filters={pane}
            onPatchFilters={(patch) => onPatchPane(index + 1, patch)}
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
            isActive={panes.length > 1 && activePane === index + 1}
            onActivate={() => setActivePane(index + 1)}
            isZoomed={view.zoom === index + 1}
            // Colapsado: otro terminal está maximizado. El componente sigue
            // MONTADO (si se desmontara perdería su histórico cargado, su
            // selección y su corte de "limpiar") y rendea sólo su rail.
            isCollapsed={view.zoom > 0 && view.zoom !== index + 1}
            onToggleZoom={() =>
              onPatchView({ zoom: view.zoom === index + 1 ? 0 : index + 1 })
            }
            onClose={
              onRemovePane && panes.length > 1
                ? () => onRemovePane(index + 1)
                : undefined
            }
            variant={variant}
            onOpenFullConsole={onOpenFullConsole}
          />
        ))}
      />
    </div>
  );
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
