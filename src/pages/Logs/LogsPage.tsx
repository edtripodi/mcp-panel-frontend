import { Button } from "@heroui/button";
import { Card, CardBody } from "@heroui/card";
import { useQuery } from "@tanstack/react-query";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { getListarFuentesLogs } from "../../api/logsClient";
import { AppTooltip } from "../../components/ChartTooltipCard";
import { LogsFilters } from "./components/LogsFilters";
import { LogsLevelSummary } from "./components/LogsLevelSummary";
import { LogSourceTree } from "./components/LogSourceTree";
import { LogsWorkspace, type LogsPaneState } from "./components/LogsWorkspace";
import {
  EMPTY_LOGS_FILTERS,
  envsForFilter,
  type LogsFiltersState,
  type LogsViewState,
} from "./types/filters";
import {
  filtersFromUrl, filtersToUrl, viewFromUrl,
} from "./utils/serializeFilters";

/** Consola de logs de runtime. Backfill histórico (`GET
 *  /api/management/logs`) + live tail por el bus WS (`GET /ws`), con el
 *  catálogo de fuentes de `GET /logs/sources` alimentando el árbol.
 *
 *  Los filtros viven en la URL (link compartible reproduce la vista). El
 *  view-mode — preset del rango, live on/off, columna de fuentes — también,
 *  pero fuera de `hasActiveLogsFilters`: sobrevive a "Limpiar filtros". */
export function LogsPage() {
  const [sp, setSp] = useSearchParams();
  const filters = useMemo<LogsFiltersState>(() => filtersFromUrl(sp), [sp]);
  const view = useMemo<LogsViewState>(() => viewFromUrl(sp), [sp]);

  // Ancla única del muestreo del catálogo. La comparten el desplegable de
  // loggers y el resumen por nivel: con la misma ancla arman la misma query
  // key y TanStack sirve UNA sola request para los dos.
  const [catalogAnchorMs] = useState(() => Date.now());

  // `setSp` funcional en los tres writers: leer `sp` del closure pierde
  // updates cuando entran dos patches en el mismo tick.
  const handlePatchFilters = useCallback(
    (patch: Partial<LogsFiltersState>) => {
      setSp(
        (prev) =>
          filtersToUrl(
            { ...filtersFromUrl(prev), ...patch },
            viewFromUrl(prev),
          ),
        { replace: true },
      );
    },
    [setSp],
  );

  const handlePatchView = useCallback(
    (patch: Partial<LogsViewState>) => {
      setSp(
        (prev) =>
          filtersToUrl(filtersFromUrl(prev), {
            ...viewFromUrl(prev),
            ...patch,
          }),
        { replace: true },
      );
    },
    [setSp],
  );

  const handleResetFilters = useCallback(() => {
    setSp(
      (prev) => filtersToUrl(EMPTY_LOGS_FILTERS, viewFromUrl(prev)),
      { replace: true },
    );
  }, [setSp]);

  const envs = envsForFilter(filters.env);

  const panes = useMemo<LogsPaneState[]>(
    () => [{ id: 1, selection: filters.sources, filters }],
    [filters],
  );

  // Misma key que usa `LogsConsolePanel` — TanStack dedupea, así que el
  // árbol de la página y la consola (o el embed de Infraestructura)
  // comparten una sola request.
  const sourcesQuery = useQuery({
    queryKey: ["getListarFuentesLogs", filters.env],
    queryFn: () =>
      getListarFuentesLogs(
        filters.env === "all" ? {} : { env: filters.env },
      ),
    staleTime: 60_000,
  });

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
        <Card shadow="sm" className="min-h-0">
          <CardBody
            className={`flex flex-col h-full overflow-hidden ${
              view.tree ? "gap-3" : "p-1 items-center"
            }`}
          >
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
                className="self-end shrink-0"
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

            {/* Plegada, la columna no rendea nada más: no es "mostrar de a
                poco", es no ocupar el ancho. */}
            {view.tree && (
              <>
                {/* Filtros arriba: fijan el universo (entorno, ventana,
                    nivel, logger, texto). El árbol de abajo elige dentro de
                    ese universo y es la parte que crece, así que se queda con
                    el scroll. */}
                <div className="flex-shrink-0">
                  <LogsFilters
                    filters={filters}
                    onPatch={handlePatchFilters}
                    onReset={handleResetFilters}
                    selection={filters.sources}
                    preset={view.preset}
                    onPresetChange={(preset) => handlePatchView({ preset })}
                    catalogAnchorMs={catalogAnchorMs}
                  />
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto border-t border-divider pt-3">
                  <LogSourceTree
                    data={sourcesQuery.data}
                    isLoading={sourcesQuery.isLoading}
                    error={sourcesQuery.isError ? sourcesQuery.error : null}
                    envs={envs}
                    selection={filters.sources}
                    onChange={(sources) => handlePatchFilters({ sources })}
                  />
                </div>
                {/* El pie de la columna era ~180px de aire muerto. */}
                <div className="flex-shrink-0 border-t border-divider pt-2">
                  <LogsLevelSummary
                    filters={filters}
                    preset={view.preset}
                    catalogAnchorMs={catalogAnchorMs}
                  />
                </div>
              </>
            )}
          </CardBody>
        </Card>

        <Card shadow="sm" className="min-h-0">
          <CardBody className="flex flex-col gap-2 h-full overflow-hidden p-2">
            <LogsWorkspace
              panes={panes}
              onPatchPaneFilters={(_paneId, patch) => handlePatchFilters(patch)}
              view={view}
              onPatchView={handlePatchView}
              variant="full"
            />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
