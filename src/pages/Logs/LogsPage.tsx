import { Button } from "@heroui/button";
import { Card, CardBody } from "@heroui/card";
import { Grid2x2, PanelTop, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "react-router-dom";
import { AppTooltip } from "../../components/ChartTooltipCard";
import {
  ViewModeSwitch,
  readStoredViewMode,
  writeStoredViewMode,
  type ViewModeOption,
} from "../../components/ViewModeSwitch";
import { LogsGlobalFilterBar } from "./components/LogsGlobalFilterBar";
import { LogsWorkspace } from "./components/LogsWorkspace";
import {
  DEFAULT_LOGS_VIEW,
  EMPTY_LOGS_GLOBAL_OVERRIDE,
  LOGS_LAYOUT_MODES,
  MAX_LOGS_PANES,
  type LogsFiltersState,
  type LogsGlobalOverride,
  type LogsLayoutMode,
  type LogsViewState,
} from "./types/filters";
import type { TerminalId } from "./types/terminal";
import {
  addPane,
  logsStateFromUrl,
  logsStateToUrl,
  movePane,
  patchPane,
  removePane,
  renamePane,
  setMinimized,
  type LogsUrlState,
} from "./utils/paneState";

/** Sección para persistir el layout de los terminales, con la convención de
 *  storage compartida del panel (`mcp-panel:view-mode:<section>`). */
const LAYOUT_SECTION = "logs-panes";

/** El `md` de Tailwind. Debajo de eso la grilla no tiene sentido: partir
 *  375px en dos daría dos terminales de 185px. */
const NARROW_QUERY = "(max-width: 767.98px)";

/** El breakpoint se lee con `useSyncExternalStore` y no con un `useEffect`
 *  que sincronice estado: es una lectura del entorno, no estado propio. */
function subscribeNarrow(onChange: () => void): () => void {
  const mql = window.matchMedia(NARROW_QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

function getNarrowSnapshot(): boolean {
  return window.matchMedia(NARROW_QUERY).matches;
}

/** Sin `window` (SSR, tests) se asume ancho: es el caso que no rompe nada. */
function getNarrowServerSnapshot(): boolean {
  return false;
}

/** Las dos vistas del multiplexor. Se rendean **siempre**, incluso con un
 *  solo terminal: con uno las dos se ven igual, y así no hay un control que
 *  aparezca y desaparezca ni un botón deshabilitado que explicar. */
const LAYOUT_OPTIONS: readonly ViewModeOption<LogsLayoutMode>[] = [
  { key: "tabs", label: "Terminales en tabs", icon: <PanelTop size={16} /> },
  { key: "grid", label: "Terminales en grilla 2x2", icon: <Grid2x2 size={16} /> },
];

/** Consola de logs de runtime — un **multiplexor de terminales**. Backfill
 *  histórico (`GET /api/management/logs`) + live tail por el bus WS
 *  (`GET /ws`), con el catálogo de `GET /logs/sources` alimentando el menú de
 *  contenedores de cada terminal.
 *
 *  **La página no tiene filtros propios.** Desde el plan #2250 cada terminal
 *  se encuadra solo —entorno, ventana, contenedores, niveles, logger,
 *  búsqueda— con la barra de `LogsFilterBar`, y lo único que queda global es
 *  lo que no puede ser de un terminal: la conexión al bus y cómo se reparten
 *  la pantalla. Por eso desapareció la columna izquierda: sin un árbol
 *  compartido no hay un terminal "enfocado" al que apuntarle. */
export function LogsPage() {
  const [sp, setSp] = useSearchParams();
  const state = useMemo(() => logsStateFromUrl(sp), [sp]);
  const { panes, view } = state;

  // El overlay global vive fuera de la URL a propósito: es un modo puntual
  // para correlacionar N terminales contra la misma hora/texto, no una vista
  // que se comparta. Compartir un link con overlay prendido escondería que
  // los filtros que se ven en cada barra NO son los que están actuando.
  const [globalOverride, setGlobalOverride] = useState<LogsGlobalOverride>(
    EMPTY_LOGS_GLOBAL_OVERRIDE,
  );

  // `setSp` en forma funcional en TODOS los writers: leer `sp` del closure
  // pierde updates cuando entran dos patches en el mismo tick.
  const writeState = useCallback(
    (update: (prev: LogsUrlState) => LogsUrlState) => {
      setSp((prev) => logsStateToUrl(update(logsStateFromUrl(prev))), {
        replace: true,
      });
    },
    [setSp],
  );

  const handlePatchPane = useCallback(
    (id: TerminalId, patch: Partial<LogsFiltersState>) => {
      writeState((prev) => patchPane(prev, id, patch));
    },
    [writeState],
  );

  /** Bulk apply del mismo patch a varios panes en UNA sola llamada a
   *  `writeState`. Fanout-en-loop con `handlePatchPane` **no sirve**: cada
   *  invocación de `setSp((prev) => …)` de react-router captura
   *  `searchParams` del render actual en su closure, así que N llamadas en
   *  el mismo tick ven el mismo `prev` y sólo la última update sobrevive
   *  (bug del "aplicar a todas las terminales" que sólo pisaba la última). */
  const handleApplyRangeToPanes = useCallback(
    (
      targetIds: readonly TerminalId[],
      rangePatch: Partial<LogsFiltersState>,
    ) => {
      if (targetIds.length === 0) return;
      writeState((prev) => {
        let next = prev;
        for (const id of targetIds) next = patchPane(next, id, rangePatch);
        return next;
      });
    },
    [writeState],
  );

  const handlePatchView = useCallback(
    (patch: Partial<LogsViewState>) => {
      writeState((prev) => ({ ...prev, view: { ...prev.view, ...patch } }));
    },
    [writeState],
  );

  const handleLayoutChange = useCallback(
    (layout: LogsLayoutMode) => {
      writeStoredViewMode(LAYOUT_SECTION, layout, DEFAULT_LOGS_VIEW.layout);
      handlePatchView({ layout });
    },
    [handlePatchView],
  );

  // Seed inicial del layout desde localStorage — mismo patrón que el resto
  // del panel. Sólo en mount: después manda la URL, que es la que se comparte.
  useEffect(() => {
    if (sp.has("ui")) return;
    const stored = readStoredViewMode<LogsLayoutMode>(
      LAYOUT_SECTION,
      LOGS_LAYOUT_MODES,
    );
    if (stored && stored !== DEFAULT_LOGS_VIEW.layout) {
      handlePatchView({ layout: stored });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isNarrow = useSyncExternalStore(
    subscribeNarrow,
    getNarrowSnapshot,
    getNarrowServerSnapshot,
  );

  // La grilla cae a tabs en mobile por **derivación**, no sincronizando la
  // URL: el `?ui=grid` sigue intacto y vuelve solo al girar el teléfono o al
  // abrir el mismo link en una pantalla grande.
  const workspaceView = useMemo<LogsViewState>(
    () => (isNarrow ? { ...view, layout: "tabs" } : view),
    [isNarrow, view],
  );

  const canAddPane = panes.length < MAX_LOGS_PANES;

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-3">
      {/* Header de UNA línea. El resto del panel usa `h1` + párrafo; acá el
          alto es el recurso escaso y el párrafo no aporta nada después de la
          primera visita. Excepción documentada en el `_VIEW.md`. */}
      <header className="flex-shrink-0 flex items-baseline gap-3 min-w-0">
        <h1 className="text-xl font-bold text-foreground shrink-0">Logs</h1>
        <p className="hidden sm:block text-xs text-default-500 truncate min-w-0">
          Runtime de los backends y frontends · histórico de 14 días + tail en
          vivo
        </p>

        {/* En mobile el layout está forzado a tabs, así que el switch no se
            ofrece: un control que no puede cambiar nada es peor que no
            tenerlo. */}
        <span className="ml-auto shrink-0 flex items-center gap-2">
          {!isNarrow && (
            <ViewModeSwitch<LogsLayoutMode>
              value={view.layout}
              onChange={handleLayoutChange}
              options={LAYOUT_OPTIONS}
              ariaLabel="Cómo se reparten la pantalla los terminales"
            />
          )}
          <AppTooltip
            variant="action"
            title={
              canAddPane
                ? "Abrir otro terminal, con sus propias fuentes y filtros"
                : `El techo son ${MAX_LOGS_PANES} terminales: más abajo de eso ninguno se lee`
            }
          >
            <span className="shrink-0 inline-flex">
              <Button
                size="sm"
                variant="flat"
                startContent={<Plus size={14} />}
                isDisabled={!canAddPane}
                onPress={() => writeState((prev) => addPane(prev))}
              >
                Terminal
              </Button>
            </span>
          </AppTooltip>
        </span>
      </header>

      <Card shadow="sm" className="flex-1 min-h-0">
        <CardBody className="flex flex-col gap-2 h-full overflow-hidden p-2">
          {/* La barra global sólo tiene sentido con >1 terminal: aplicar un
              overlay sobre un único terminal es equivalente a editarle sus
              filtros propios, y ese caso ya lo cubre la barra de arriba. */}
          {panes.length > 1 && (
            <LogsGlobalFilterBar
              value={globalOverride}
              onChange={setGlobalOverride}
            />
          )}
          <LogsWorkspace
            panes={panes}
            onPatchPane={handlePatchPane}
            onApplyRangeToPanes={handleApplyRangeToPanes}
            view={workspaceView}
            onPatchView={handlePatchView}
            onRemovePane={(id) =>
              writeState((prev) => removePane(prev, id))
            }
            onMovePane={(from, to) =>
              writeState((prev) => movePane(prev, from, to))
            }
            onRenamePane={(id, name) =>
              writeState((prev) => renamePane(prev, id, name))
            }
            onToggleMinimizePane={(id, minimized) =>
              writeState((prev) => setMinimized(prev, id, minimized))
            }
            onAddPane={
              canAddPane
                ? () => writeState((prev) => addPane(prev))
                : undefined
            }
            globalOverride={globalOverride}
            variant="full"
          />
        </CardBody>
      </Card>
    </div>
  );
}
