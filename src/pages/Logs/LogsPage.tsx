import { Button } from "@heroui/button";
import { Card, CardBody } from "@heroui/card";
import {
  Drawer, DrawerBody, DrawerContent, DrawerHeader,
} from "@heroui/drawer";
import { useQuery } from "@tanstack/react-query";
import {
  Grid2x2, PanelLeftClose, PanelLeftOpen, Plus, Rows3, SlidersHorizontal,
} from "lucide-react";
import {
  useCallback, useEffect, useMemo, useState, useSyncExternalStore,
} from "react";
import { useSearchParams } from "react-router-dom";
import { getListarFuentesLogs } from "../../api/logsClient";
import { AppTooltip } from "../../components/ChartTooltipCard";
import {
  ViewModeSwitch,
  readStoredViewMode,
  writeStoredViewMode,
  type ViewModeOption,
} from "../../components/ViewModeSwitch";
import { LogsFilters } from "./components/LogsFilters";
import { LogsLevelSummary } from "./components/LogsLevelSummary";
import { LogSourceTree } from "./components/LogSourceTree";
import { LogsWorkspace, type LogsPaneState } from "./components/LogsWorkspace";
import {
  DEFAULT_LOGS_VIEW,
  EMPTY_LOGS_FILTERS,
  LOGS_LAYOUT_MODES,
  MAX_LOGS_PANES,
  effectiveFilters,
  envsForFilter,
  type LogsFiltersState,
  type LogsLayoutMode,
  type LogsViewState,
} from "./types/filters";
import {
  addPane,
  logsStateFromUrl,
  logsStateToUrl,
  patchFilters,
  removePane,
  type LogsUrlState,
} from "./utils/paneState";

/** Sección para persistir el layout de los terminales, con la convención de
 *  storage compartida del panel (`mcp-panel:view-mode:<section>`). */
const LAYOUT_SECTION = "logs-panes";

/** El `md` de Tailwind. Debajo de eso la columna de fuentes no puede quedar
 *  apilada arriba: empujaría la consola abajo del fold, que es todo lo que
 *  esta pantalla tiene para dar. */
const NARROW_QUERY = "(max-width: 767.98px)";

/** El breakpoint se lee con `useSyncExternalStore` y no con un `useEffect`
 *  que sincronice estado: así el panel de fuentes se monta **una sola vez**
 *  —en la columna o en el drawer, nunca en los dos— y no hay render dual de
 *  `LogsFilters` (que tiene su propia query y su propio estado de inputs). */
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
  { key: "stack", label: "Terminales apilados", icon: <Rows3 size={16} /> },
  { key: "grid", label: "Terminales en grilla", icon: <Grid2x2 size={16} /> },
];

/** Consola de logs de runtime — un **multiplexor de terminales**. Backfill
 *  histórico (`GET /api/management/logs`) + live tail por el bus WS
 *  (`GET /ws`), con el catálogo de `GET /logs/sources` alimentando el árbol.
 *
 *  Los filtros viven en la URL (un link reproduce la vista) y están partidos
 *  en dos: `env` y la ventana son del workspace entero; fuentes, nivel,
 *  logger y búsqueda son **de cada terminal**, con sufijo numérico. El
 *  view-mode — preset, live, columna de fuentes, layout, foco y zoom — queda
 *  fuera de `hasActiveLogsFilters` y sobrevive a "Limpiar filtros". */
export function LogsPage() {
  const [sp, setSp] = useSearchParams();
  const state = useMemo(() => logsStateFromUrl(sp), [sp]);
  const { global, panes, view } = state;

  // Ancla única del muestreo del catálogo. La comparten el desplegable de
  // loggers y el resumen por nivel: con la misma ancla arman la misma query
  // key y TanStack sirve UNA sola request para los dos.
  const [catalogAnchorMs] = useState(() => Date.now());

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

  /** Un patch de filtros efectivos se rutea solo: `env`/`since`/`until` van
   *  a lo global y el resto al terminal indicado. */
  const handlePatchPaneFilters = useCallback(
    (paneId: number, patch: Partial<LogsFiltersState>) => {
      writeState((prev) => patchFilters(prev, paneId, patch));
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

  const handleResetFilters = useCallback(() => {
    // Limpia el terminal enfocado y lo global; el view-mode queda intacto.
    writeState((prev) =>
      patchFilters(prev, prev.view.focus, EMPTY_LOGS_FILTERS),
    );
  }, [writeState]);

  const focusedId = view.focus;
  const envs = envsForFilter(global.env);

  const focusedFilters = useMemo(
    () => effectiveFilters(global, panes[focusedId - 1] ?? panes[0]),
    [global, panes, focusedId],
  );

  const paneStates = useMemo<LogsPaneState[]>(
    () =>
      panes.map((pane, index) => ({
        id: index + 1,
        selection: pane.sources,
        filters: effectiveFilters(global, pane),
      })),
    [panes, global],
  );

  const paneSelections = useMemo(
    () => panes.map((pane) => pane.sources),
    [panes],
  );

  // Misma key que usa `LogsConsolePanel` — TanStack dedupea, así que el
  // árbol de la página y la consola (o el embed de Infraestructura)
  // comparten una sola request.
  const sourcesQuery = useQuery({
    queryKey: ["getListarFuentesLogs", global.env],
    queryFn: () =>
      getListarFuentesLogs(global.env === "all" ? {} : { env: global.env }),
    staleTime: 60_000,
  });

  const canAddPane = panes.length < MAX_LOGS_PANES;

  const isNarrow = useSyncExternalStore(
    subscribeNarrow,
    getNarrowSnapshot,
    getNarrowServerSnapshot,
  );
  const [sourcesOpen, setSourcesOpen] = useState(false);

  // La grilla cae a apilado en mobile por **derivación**, no sincronizando
  // la URL: el `?ui=grid` sigue intacto y vuelve solo al girar el teléfono o
  // al abrir el mismo link en una pantalla grande. Partir 375px en dos daría
  // dos terminales de 185px, que no son terminales.
  const workspaceView = useMemo<LogsViewState>(
    () => (isNarrow ? { ...view, layout: "stack" } : view),
    [isNarrow, view],
  );

  /** El panel de fuentes se arma una sola vez y se monta en un solo lugar:
   *  la columna en `md+`, el drawer abajo de eso. */
  const sourcesPanel = (
    <>
      {/* Filtros arriba: fijan el universo (entorno, ventana, nivel, logger,
          texto). El árbol de abajo elige dentro de ese universo y es la parte
          que crece, así que se queda con el scroll. */}
      <div className="flex-shrink-0">
        <LogsFilters
          filters={focusedFilters}
          onPatch={(patch) => handlePatchPaneFilters(focusedId, patch)}
          onReset={handleResetFilters}
          selection={focusedFilters.sources}
          preset={view.preset}
          onPresetChange={(preset) => handlePatchView({ preset })}
          catalogAnchorMs={catalogAnchorMs}
          includeDebug={view.debug}
          onIncludeDebugChange={(debug) => handlePatchView({ debug })}
        />
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto border-t border-divider pt-3">
        <LogSourceTree
          data={sourcesQuery.data}
          isLoading={sourcesQuery.isLoading}
          error={sourcesQuery.isError ? sourcesQuery.error : null}
          envs={envs}
          selection={focusedFilters.sources}
          paneSelections={panes.length > 1 ? paneSelections : undefined}
          onChange={(sources) =>
            handlePatchPaneFilters(focusedId, { sources })
          }
        />
      </div>
      {/* El pie de la columna era ~180px de aire muerto. */}
      <div className="flex-shrink-0 border-t border-divider pt-2">
        <LogsLevelSummary
          filters={focusedFilters}
          preset={view.preset}
          catalogAnchorMs={catalogAnchorMs}
        />
      </div>
    </>
  );

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-3">
      {/* Header de UNA línea. El resto del panel usa `h1` + párrafo; acá el
          alto es el recurso escaso y el párrafo no aporta nada después de la
          primera visita. Excepción documentada en el `_VIEW.md`. */}
      <header className="flex-shrink-0 flex items-baseline gap-3 min-w-0">
        <h1 className="text-xl font-bold text-foreground shrink-0">Logs</h1>
        <p className="text-xs text-default-500 truncate min-w-0">
          Runtime de los backends y frontends · histórico de 14 días + tail en
          vivo
        </p>
        {/* En mobile el layout está forzado a apilado, así que el switch no
            se ofrece: un control que no puede cambiar nada es peor que no
            tenerlo. */}
        <span className="ml-auto shrink-0 flex items-center gap-2">
          {isNarrow ? (
            <Button
              size="sm"
              variant="flat"
              startContent={<SlidersHorizontal size={14} />}
              onPress={() => setSourcesOpen(true)}
            >
              Fuentes
            </Button>
          ) : (
            <ViewModeSwitch<LogsLayoutMode>
              value={view.layout}
              onChange={handleLayoutChange}
              options={LAYOUT_OPTIONS}
              ariaLabel="Cómo se reparten la pantalla los terminales"
            />
          )}
        </span>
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
              onPress={() => writeState(addPane)}
            >
              Terminal
            </Button>
          </span>
        </AppTooltip>
      </header>

      {/* Dos columnas con la de fuentes plegable a un rail de 48px. El ancho
          va por variable CSS y no por dos layouts distintos: un render dual
          por breakpoint es exactamente lo que la regla de responsive
          prohíbe. */}
      <div
        className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[var(--logs-tree-w)_1fr] gap-3 md:gap-4"
        style={
          {
            "--logs-tree-w": view.tree ? "clamp(280px, 22vw, 360px)" : "48px",
          } as React.CSSProperties
        }
      >
        {/* Debajo de `md` la columna no se rendea: el panel vive en el
            drawer de más abajo y la consola se queda con la pantalla
            entera. */}
        {!isNarrow && (
        <Card shadow="sm" className="min-h-0">
          <CardBody
            className={`flex flex-col h-full overflow-hidden ${
              view.tree ? "gap-3" : "p-1 items-center"
            }`}
          >
            <div className="flex-shrink-0 flex items-center gap-2 w-full">
              {/* Con más de un terminal, los filtros y el árbol editan el
                  ENFOCADO: sin decirlo, cada click sería una lotería. */}
              {view.tree && panes.length > 1 && (
                <span className="font-mono text-[11px] text-primary">
                  editando [{focusedId}]
                </span>
              )}
              <AppTooltip
                variant="action"
                title={
                  view.tree
                    ? "Plegar la columna de fuentes y darle el ancho al mensaje"
                    : "Desplegar filtros y árbol de fuentes"
                }
              >
                <Button
                  isIconOnly
                  size="sm"
                  variant="light"
                  className="ml-auto shrink-0"
                  aria-label={
                    view.tree
                      ? "Plegar la columna de fuentes"
                      : "Desplegar la columna de fuentes"
                  }
                  aria-expanded={view.tree}
                  onPress={() => handlePatchView({ tree: !view.tree })}
                >
                  {view.tree ? (
                    <PanelLeftClose size={16} />
                  ) : (
                    <PanelLeftOpen size={16} />
                  )}
                </Button>
              </AppTooltip>
            </div>

            {/* Plegada, la columna no rendea nada más: no es "mostrar de a
                poco", es no ocupar el ancho. */}
            {view.tree && sourcesPanel}
          </CardBody>
        </Card>
        )}

        <Card shadow="sm" className="min-h-0">
          <CardBody className="flex flex-col gap-2 h-full overflow-hidden p-2">
            <LogsWorkspace
              panes={paneStates}
              onPatchPaneFilters={handlePatchPaneFilters}
              view={workspaceView}
              onPatchView={handlePatchView}
              onRemovePane={(paneId) =>
                writeState((prev) => removePane(prev, paneId))
              }
              variant="full"
            />
          </CardBody>
        </Card>
      </div>

      {/* El mismo `sourcesPanel` de la columna, en el único contenedor que
          tiene sentido cuando la pantalla no da para dos: se abre encima, se
          elige la fuente y se cierra. */}
      {isNarrow && (
        <Drawer
          isOpen={sourcesOpen}
          onOpenChange={setSourcesOpen}
          placement="left"
          size="sm"
        >
          <DrawerContent>
            <DrawerHeader className="flex items-baseline gap-2">
              <span>Fuentes y filtros</span>
              {panes.length > 1 && (
                <span className="font-mono text-[11px] text-primary">
                  editando [{focusedId}]
                </span>
              )}
            </DrawerHeader>
            <DrawerBody className="flex flex-col gap-3 min-h-0">
              {sourcesPanel}
            </DrawerBody>
          </DrawerContent>
        </Drawer>
      )}
    </div>
  );
}
