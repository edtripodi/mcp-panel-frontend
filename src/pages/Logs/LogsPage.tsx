import { Card, CardBody } from "@heroui/card";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { getListarFuentesLogs } from "../../api/logsClient";
import type { LogEnv } from "../../api/types";
import { LogsConsolePanel } from "./components/LogsConsolePanel";
import { LogsFilters } from "./components/LogsFilters";
import { LogSourceTree } from "./components/LogSourceTree";
import {
  EMPTY_LOGS_FILTERS,
  type LogsFiltersState,
  type LogsViewState,
} from "./types/filters";
import {
  filtersFromUrl, filtersToUrl, viewFromUrl,
} from "./utils/serializeFilters";

const BOTH_ENVS: readonly LogEnv[] = ["sandbox", "prod"];

/** Consola de logs de runtime. Backfill histórico (`GET
 *  /api/management/logs`) + live tail por el bus WS (`GET /ws`), con el
 *  catálogo de fuentes de `GET /logs/sources` alimentando el árbol.
 *
 *  Los filtros viven en la URL (link compartible reproduce la vista). El
 *  view-mode — preset del rango, live on/off, línea abierta — también, pero
 *  fuera de `hasActiveLogsFilters`: sobrevive a "Limpiar filtros". */
export function LogsPage() {
  const [sp, setSp] = useSearchParams();
  const filters = useMemo<LogsFiltersState>(() => filtersFromUrl(sp), [sp]);
  const view = useMemo<LogsViewState>(() => viewFromUrl(sp), [sp]);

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

  const envs = useMemo<readonly LogEnv[]>(
    () => (filters.env === "all" ? BOTH_ENVS : [filters.env]),
    [filters.env],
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
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex-shrink-0">
        <h1 className="text-2xl font-bold text-foreground">Logs</h1>
        <p className="text-sm text-default-500 mt-1">
          Consola de los logs de runtime de los backends y frontends.
          Histórico de los últimos 14 días + tail en vivo.
        </p>
      </header>

      <div className="flex-1 min-h-0 grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6">
        <Card
          shadow="sm"
          className="col-span-4 md:col-span-3 xl:col-span-3 min-h-0"
        >
          <CardBody className="flex flex-col gap-3 h-full overflow-hidden">
            {/* Filtros arriba: fijan el universo (entorno, ventana, nivel,
                logger, texto). El árbol de abajo elige dentro de ese
                universo y es la parte que crece, así que se queda con el
                scroll. */}
            <div className="flex-shrink-0">
              <LogsFilters
                filters={filters}
                onPatch={handlePatchFilters}
                onReset={handleResetFilters}
                selection={filters.sources}
                preset={view.preset}
                onPresetChange={(preset) => handlePatchView({ preset })}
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
          </CardBody>
        </Card>

        <Card
          shadow="sm"
          className="col-span-4 md:col-span-5 xl:col-span-9 min-h-0"
        >
          <CardBody className="flex flex-col gap-3 h-full overflow-hidden">
            <LogsConsolePanel
              selection={filters.sources}
              filters={filters}
              onPatchFilters={handlePatchFilters}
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
