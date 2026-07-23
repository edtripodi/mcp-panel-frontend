import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowUp } from "lucide-react";
import { useMemo, useState } from "react";
import { getBuscarLogs } from "../../../api/logsClient";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import {
  EMPTY_LOGS_FILTERS,
  LOGS_RANGE_LABELS,
  type LogsFiltersState,
  type LogsViewState,
  type SourceSelection,
} from "../types/filters";
import type { LogFeedItem, LogLineVM } from "../types/logLine";
import { formatLogDay } from "../utils/formatLogTime";
import { mergeHistoryPages } from "../utils/mergeLogLines";
import {
  filtersToServerParams,
  resolveLogsRange,
  selectionToQueryPlan,
} from "../utils/serializeFilters";
import { LogsFeed } from "./LogsFeed";
import { LogsFilters } from "./LogsFilters";
import { LogsToolbar } from "./LogsToolbar";

export interface LogsConsolePanelProps {
  /** Qué fuentes mirar. Vacía = todas las del entorno filtrado. */
  selection: SourceSelection;
  filters: LogsFiltersState;
  onPatchFilters: (patch: Partial<LogsFiltersState>) => void;
  view: LogsViewState;
  onPatchView: (patch: Partial<LogsViewState>) => void;
  /** `full`: toolbar completa + modal de detalle. `embedded`: toolbar
   *  mínima, alto acotado. */
  variant?: "full" | "embedded";
  /** Sólo embebido; ausente ⇒ no se rendea el CTA. */
  onOpenFullConsole?: () => void;
}

/** Página inicial del histórico y paso de "cargar más". El techo es del
 *  endpoint (2000). */
const PAGE_SIZE = 200;
const MAX_LIMIT = 2000;

interface ConsoleState {
  follow: boolean;
  wrap: boolean;
  limit: number;
  /** Instante contra el que se calcula la ventana relativa del histórico.
   *  Ver `resolveLogsRange`. */
  anchorMs: number;
}

/** Consola de logs: backfill histórico + (Fase 4) tail en vivo.
 *
 *  Agnóstica al contenedor — no rendea `Card`, `Modal`, `Drawer`, `<h1>` ni
 *  botón de cierre. En `/logs` el padre es una `Card`; en `/infraestructura`
 *  es el `InfraDetailDrawer`, que ya trae header y X. */
export function LogsConsolePanel({
  selection, filters, onPatchFilters, view, onPatchView,
  variant = "full", onOpenFullConsole,
}: LogsConsolePanelProps) {
  const [state, setState] = useState<ConsoleState>({
    follow: true,
    wrap: false,
    limit: PAGE_SIZE,
    anchorMs: Date.now(),
  });
  const patch = (p: Partial<ConsoleState>) =>
    setState((prev) => ({ ...prev, ...p }));

  const queryPlan = useMemo(
    () => selectionToQueryPlan(selection),
    [selection],
  );

  const range = useMemo(
    () => resolveLogsRange(filters, view, state.anchorMs),
    [filters, view, state.anchorMs],
  );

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
    placeholderData: keepPreviousData,
  });

  const backfill = useMemo(
    () => mergeHistoryPages(historyQuery.data ?? [], state.limit),
    [historyQuery.data, state.limit],
  );

  const items = useMemo(() => buildFeedItems(backfill), [backfill]);

  const canLoadMore =
    backfill.length >= state.limit && state.limit < MAX_LIMIT;

  const emptyLabel =
    selection.length === 0
      ? "Elegí una o varias fuentes en el árbol, o dejá la selección vacía para ver todo el entorno."
      : "No hay logs para estos filtros en la ventana elegida. Probá ampliar el rango o sacar el filtro de nivel.";

  return (
    <div className="flex flex-col h-full min-h-0 gap-2">
      <LogsToolbar
        wrap={state.wrap}
        follow={state.follow}
        isFetching={historyQuery.isFetching}
        onToggleWrap={() => patch({ wrap: !state.wrap })}
        onToggleFollow={() => patch({ follow: !state.follow })}
        onReload={() => patch({ anchorMs: Date.now(), limit: PAGE_SIZE })}
        startContent={
          <>
            <Chip size="sm" variant="flat" color="default">
              {backfill.length} líneas
            </Chip>
            {variant === "full" && (
              <span className="text-xs text-default-500 truncate min-w-0">
                {rangeLabel(range, view.preset)}
              </span>
            )}
          </>
        }
        endContent={
          onOpenFullConsole ? (
            <Button size="sm" variant="flat" onPress={onOpenFullConsole}>
              Abrir consola completa
            </Button>
          ) : undefined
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

      {/* En `/logs` los filtros viven en la columna izquierda de la página;
          el embed no tiene esa columna, así que se los lleva adentro. */}
      {variant === "embedded" && (
        <LogsFilters
          filters={filters}
          onPatch={onPatchFilters}
          onReset={() => onPatchFilters(EMPTY_LOGS_FILTERS)}
          showEnvFilter={false}
        />
      )}

      {historyQuery.isError && <ApiErrorMessage error={historyQuery.error} />}

      {canLoadMore && (
        <div className="flex justify-center">
          <Button
            size="sm"
            variant="light"
            startContent={<ArrowUp size={14} />}
            isDisabled={historyQuery.isFetching}
            onPress={() =>
              patch({ limit: Math.min(MAX_LIMIT, state.limit + PAGE_SIZE) })
            }
          >
            Cargar {PAGE_SIZE} líneas más viejas
          </Button>
        </div>
      )}

      <LogsFeed
        items={items}
        wrap={state.wrap}
        follow={state.follow}
        isLoading={historyQuery.isLoading}
        emptyLabel={emptyLabel}
      />
    </div>
  );
}

/** Líneas → ítems del feed, insertando el corte de día. El corte se calcula
 *  sobre la fecha en ART, que es la que ve el usuario. */
function buildFeedItems(lines: readonly LogLineVM[]): LogFeedItem[] {
  const out: LogFeedItem[] = [];
  let lastDay = "";
  for (const line of lines) {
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
    out.push({ kind: "line", id: line.id, line });
  }
  return out;
}

function rangeLabel(
  range: { since?: string; until?: string },
  preset: LogsViewState["preset"],
): string {
  if (preset !== "custom") return `Ventana: ${LOGS_RANGE_LABELS[preset]}`;
  if (!range.since && !range.until) return "Ventana: 24 horas (default del server)";
  if (range.since && range.until) {
    return `${formatLogDay(range.since)} → ${formatLogDay(range.until)}`;
  }
  if (range.since) return `Desde ${formatLogDay(range.since)}`;
  return `Hasta ${formatLogDay(range.until ?? "")}`;
}
