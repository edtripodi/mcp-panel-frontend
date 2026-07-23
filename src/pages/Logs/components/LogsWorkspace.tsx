import {
  useEffect, useMemo, useRef, useState, useSyncExternalStore,
} from "react";
import { logsWs, type LogsWsPayload } from "../../../api/logsWsClient";
import type { LogEnv } from "../../../api/types";
import { getAccessToken } from "../../../auth/token";
import {
  envsForFilter,
  type LogsFiltersState,
  type LogsViewState,
  type SourceSelection,
} from "../types/filters";
import type { LogLineVM } from "../types/logLine";
import type { LogsLagMark } from "../types/logsWs";
import {
  readLogsLayout, writeLogsLayout, type LogsLayout,
} from "../utils/layoutStorage";
import { compareLogTs } from "../utils/mergeLogLines";
import { targetBudget } from "../utils/paneState";
import { envWildcard } from "../utils/sourceSelection";
import { topicsForSelection } from "../utils/topicsForSelection";
import { LogsConsolePanel } from "./LogsConsolePanel";
import { LogsPaneGrid } from "./LogsPaneGrid";

/** Un terminal del multiplexor. `selection` no siempre es `filters.sources`:
 *  el embed de Infraestructura la deriva del slug del drawer. */
export interface LogsPaneState {
  /** Número visible del terminal y sufijo de sus params en la URL. */
  id: number;
  selection: SourceSelection;
  filters: LogsFiltersState;
}

export interface LogsWorkspaceProps {
  panes: readonly LogsPaneState[];
  onPatchPaneFilters: (
    paneId: number,
    patch: Partial<LogsFiltersState>,
  ) => void;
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
  panes, onPatchPaneFilters, view, onPatchView, onRemovePane,
  variant = "full", onOpenFullConsole,
}: LogsWorkspaceProps) {
  const [live, setLive] = useState<LiveBuffer>({ lines: [], lags: [] });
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

  // Un pane sin selección mira todo su entorno: se expande al comodín acá,
  // así la unión es homogénea y `topicsForSelection` la colapsa de una sola
  // pasada (componentes → slug → entorno) contra el techo de 50 del contrato.
  const unionSelection = useMemo(() => {
    const out = new Set<string>();
    for (const pane of panes) {
      if (pane.selection.length === 0) {
        for (const env of envsForFilter(pane.filters.env)) {
          out.add(envWildcard(env));
        }
        continue;
      }
      for (const key of pane.selection) out.add(key);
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
        panes={panes.map((pane) => (
          <LogsConsolePanel
            key={pane.id}
            index={pane.id}
            selection={pane.selection}
            filters={pane.filters}
            onPatchFilters={(patch) => onPatchPaneFilters(pane.id, patch)}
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
            isFocused={panes.length > 1 && view.focus === pane.id}
            onFocus={() => onPatchView({ focus: pane.id })}
            isZoomed={view.zoom === pane.id}
            // Colapsado: otro terminal está maximizado. El componente sigue
            // MONTADO (si se desmontara perdería su histórico cargado, su
            // selección y su corte de "limpiar") y rendea sólo su rail.
            isCollapsed={view.zoom > 0 && view.zoom !== pane.id}
            onToggleZoom={() =>
              onPatchView({ zoom: view.zoom === pane.id ? 0 : pane.id })
            }
            onClose={
              onRemovePane && panes.length > 1
                ? () => onRemovePane(pane.id)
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
