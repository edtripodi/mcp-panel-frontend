import { Autocomplete, AutocompleteItem } from "@heroui/autocomplete";
import { Button } from "@heroui/button";
import { Input } from "@heroui/input";
import { Select, SelectItem } from "@heroui/select";
import { useQuery } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { getBuscarLogs } from "../../../api/logsClient";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import SelectorRangoHoras from "../../../components/SelectorRangoHoras/SelectorRangoHoras";
import {
  SearchModeSelector, type SearchMode,
} from "../../../components/SearchModeSelector";
import {
  DEFAULT_LOGS_VIEW,
  hasActiveLogsFilters,
  type LogsFiltersState,
  type LogsRangePreset,
  type SourceSelection,
} from "../types/filters";
import { LOG_LEVEL_OPTIONS } from "../utils/levelMeta";
import {
  filtersToCatalogParams,
  resolveLogsRange,
  selectionToQueryPlan,
} from "../utils/serializeFilters";
import { LogsEnvTabs } from "./LogsEnvTabs";

export interface LogsFiltersProps {
  filters: LogsFiltersState;
  onPatch: (patch: Partial<LogsFiltersState>) => void;
  onReset: () => void;
  /** Fuentes elegidas — acotan el catálogo de loggers a lo que se está
   *  mirando. */
  selection: SourceSelection;
  preset: LogsRangePreset;
  onPresetChange: (preset: LogsRangePreset) => void;
  /** El embed de Infraestructura mira un entorno fijo (lo que corre ahora),
   *  así que apaga las tabs en vez de duplicar el eje. */
  showEnvFilter?: boolean;
  /** Ancla del catálogo, cuando el padre necesita compartirla. `/logs` la
   *  pasa para que el desplegable de loggers y el resumen por nivel armen la
   *  MISMA query key y TanStack sirva una sola request. Sin ella (el embed),
   *  el bloque se fija la suya al montar. */
  catalogAnchorMs?: number;
  /** Incluir DEBUG cuando no hay niveles elegidos. Es **view-mode del
   *  workspace**, no un filtro del terminal: el toggle vive acá porque es
   *  parte de "qué niveles estoy mirando" — puesto en el encabezado del
   *  terminal, con cuatro abiertos, se leería como si fuera de ese terminal
   *  solo. */
  includeDebug?: boolean;
  onIncludeDebugChange?: (next: boolean) => void;
}

/** Líneas que se muestrean para armar el desplegable de loggers. */
const LOGGER_SAMPLE_LIMIT = 500;

const SEARCH_MODES: readonly SearchMode[] = ["q", "regex"];
const SEARCH_LABELS: Partial<Record<SearchMode, string>> = {
  q: "Texto",
  regex: "Regex",
};

/** Filtros del histórico, todos server-side.
 *
 *  Los inputs de texto usan estado local + commit en Enter/blur: atar el
 *  `value` directo a la URL pierde caracteres bajo tipeo rápido en el
 *  pipeline `setSp → history → useSearchParams → re-render`.
 *
 *  No van dentro de un `<form>`: Enter dispararía un submit y recargaría. */
export function LogsFilters({
  filters, onPatch, onReset, selection, preset, onPresetChange,
  showEnvFilter = true, catalogAnchorMs,
  includeDebug = false, onIncludeDebugChange,
}: LogsFiltersProps) {
  const [text, setText] = useState({
    logger: filters.logger,
    search: filters.regex || filters.q,
  });
  const [mode, setMode] = useState<SearchMode>(filters.regex ? "regex" : "q");

  // Espejo del texto del Autocomplete. Dentro de un mismo evento, HeroUI
  // dispara `onInputChange` y después `onSelectionChange`; el segundo handler
  // leería del state todavía sin aplicar. Con el ref los tres caminos
  // (elegir de la lista, tipear un valor propio, limpiar con la X) commitean
  // el valor correcto.
  const loggerTextRef = useRef(filters.logger);

  // Reconciliación con la URL: deep-link, browser-back o "Limpiar filtros"
  // cambian el valor committed sin pasar por el input.
  useEffect(() => {
    loggerTextRef.current = filters.logger;
    setText({
      logger: filters.logger,
      search: filters.regex || filters.q,
    });
    if (filters.regex) setMode("regex");
    else if (filters.q) setMode("q");
  }, [filters.logger, filters.q, filters.regex]);

  // ---- Catálogo de loggers -------------------------------------------------
  //
  // El MCP no expone un endpoint de loggers: `/logs/sources` llega hasta
  // `(env, kind, slug, component)` y nada más. Así que la lista se deriva de
  // una muestra de líneas de las fuentes elegidas — son los loggers que
  // realmente aparecen en la ventana, ordenados por frecuencia.
  //
  // El ancla se fija una vez por montaje: el desplegable no necesita seguir
  // al segundo y un `since` móvil sería una query key nueva por render.
  const [ownAnchorMs] = useState(() => Date.now());
  const anchorMs = catalogAnchorMs ?? ownAnchorMs;
  const queryPlan = useMemo(
    () => selectionToQueryPlan(selection),
    [selection],
  );
  const catalogRange = useMemo(
    () =>
      resolveLogsRange(
        filters,
        { preset },
        anchorMs,
      ),
    [filters, preset, anchorMs],
  );

  const loggersQuery = useQuery({
    queryKey: [
      "getBuscarLogs",
      "loggers",
      {
        env: filters.env,
        targets: queryPlan.targets,
        since: catalogRange.since ?? "",
        until: catalogRange.until ?? "",
      },
    ],
    queryFn: () =>
      Promise.all(
        queryPlan.targets.map((t) =>
          getBuscarLogs(
            filtersToCatalogParams(filters, t, catalogRange, LOGGER_SAMPLE_LIMIT),
          ),
        ),
      ),
    staleTime: 60_000,
  });

  const loggerOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const page of loggersQuery.data ?? []) {
      for (const line of page?.logs ?? []) {
        if (!line?.logger) continue;
        counts.set(line.logger, (counts.get(line.logger) ?? 0) + 1);
      }
    }
    // El valor activo siempre está en la lista, aunque no haya aparecido en
    // la muestra (deep-link a un logger de una ventana vieja).
    if (filters.logger && !counts.has(filters.logger)) {
      counts.set(filters.logger, 0);
    }
    return Array.from(counts.entries())
      .map(([logger, count]) => ({ logger, count }))
      .sort((a, b) => b.count - a.count || a.logger.localeCompare(b.logger));
  }, [loggersQuery.data, filters.logger]);

  // ---- Commits -------------------------------------------------------------

  const commitLogger = (value: string) => {
    if (value !== filters.logger) onPatch({ logger: value });
  };

  const commitSearch = (value: string, nextMode: SearchMode) => {
    // Sólo uno de los dos params viaja: el server los acepta juntos, pero
    // combinarlos desde un único input sería mentirle al usuario sobre qué
    // está aplicando.
    const patch =
      nextMode === "regex"
        ? { regex: value, q: "" }
        : { q: value, regex: "" };
    if (patch.q !== filters.q || patch.regex !== filters.regex) onPatch(patch);
  };

  const handleModeChange = (next: SearchMode) => {
    setMode(next);
    if (text.search) commitSearch(text.search, next);
  };

  const searchDirty =
    text.search !== (mode === "regex" ? filters.regex : filters.q);
  const loggerDirty = text.logger !== filters.logger;

  const active = hasActiveLogsFilters(filters);

  // Sin labels: en una columna de 3/12 cada label flotante cuesta ~20px de
  // alto por control. El placeholder dice lo mismo y el `aria-label` cubre la
  // accesibilidad, así que los cuatro controles quedan a 32px parejos.
  return (
    <div className="space-y-2">
      {showEnvFilter && (
        <LogsEnvTabs
          value={filters.env}
          onChange={(env) => onPatch({ env })}
        />
      )}

      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0">
          <Select
            size="sm"
            variant="bordered"
            aria-label="Nivel"
            // El placeholder dice el implícito, que dejó de ser "todos": sin
            // elección explícita DEBUG queda afuera, y eso hay que poder
            // leerlo sin abrir el desplegable.
            placeholder={
              includeDebug ? "Nivel — todos" : "Nivel — todos menos DEBUG"
            }
            selectionMode="multiple"
            selectedKeys={new Set(filters.levels)}
            onSelectionChange={(keys) =>
              onPatch({ levels: Array.from(keys).map(String) })
            }
          >
            {LOG_LEVEL_OPTIONS.map((lvl) => (
              <SelectItem key={lvl} textValue={lvl}>
                {lvl}
              </SelectItem>
            ))}
          </Select>
        </div>

        {/* Con niveles elegidos a mano el toggle no tiene nada que hacer: la
            elección explícita se respeta tal cual, DEBUG incluido. Queda
            deshabilitado con el motivo en el tooltip, envuelto en un `span`
            porque un botón deshabilitado no dispara los eventos que el
            tooltip necesita. */}
        {onIncludeDebugChange && (
          <AppTooltip
            variant="action"
            title={
              filters.levels.length > 0
                ? "El nivel está elegido a mano: se respeta tal cual, DEBUG incluido si lo marcaste"
                : includeDebug
                  ? "Dejar DEBUG afuera — en sandbox es casi todo ruido de daphne"
                  : "Incluir DEBUG en el tail en vivo (el histórico no lo guarda)"
            }
          >
            <span className="inline-flex shrink-0">
              <Button
                size="sm"
                variant={includeDebug ? "flat" : "light"}
                color={includeDebug ? "primary" : "default"}
                className="min-w-0 px-2 font-mono text-[11px]"
                aria-label="Incluir DEBUG"
                aria-pressed={includeDebug}
                isDisabled={filters.levels.length > 0}
                onPress={() => onIncludeDebugChange(!includeDebug)}
              >
                DBG
              </Button>
            </span>
          </AppTooltip>
        )}

        <SelectorRangoHoras
          iconOnly
          periodo={preset}
          desde={filters.since}
          hasta={filters.until}
          onChange={(periodo, desde, hasta) => {
            onPresetChange(periodo);
            onPatch({ since: desde, until: hasta });
          }}
          onReset={() => {
            onPresetChange(DEFAULT_LOGS_VIEW.preset);
            onPatch({ since: "", until: "" });
          }}
        />

        <AppTooltip
          variant="action"
          title={
            active
              ? "Limpiar todos los filtros"
              : "No hay filtros activos para limpiar"
          }
        >
          <span className="inline-flex">
            <Button
              isIconOnly
              size="sm"
              variant="light"
              aria-label="Limpiar todos los filtros"
              isDisabled={!active}
              onPress={onReset}
            >
              <RotateCcw size={16} />
            </Button>
          </span>
        </AppTooltip>
      </div>

      <Input
        size="sm"
        variant="bordered"
        aria-label={
          mode === "regex"
            ? "Buscar por expresión regular POSIX"
            : "Buscar texto en el mensaje"
        }
        placeholder={
          mode === "regex" ? "POSIX — Enter para aplicar" : "Enter para aplicar"
        }
        color={searchDirty ? "warning" : "default"}
        value={text.search}
        onValueChange={(v) => setText((prev) => ({ ...prev, search: v }))}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commitSearch(text.search, mode);
          }
        }}
        onBlur={() => commitSearch(text.search, mode)}
        startContent={
          <SearchModeSelector
            value={mode}
            onChange={handleModeChange}
            labels={SEARCH_LABELS}
            modes={SEARCH_MODES}
          />
        }
      />

      {/* El logger va después de la búsqueda: se elige sobre lo que ya se
          está mirando, no antes de mirar. */}
      <Autocomplete
        size="sm"
        variant="bordered"
        aria-label="Logger"
        placeholder={
          loggersQuery.isLoading
            ? "Buscando loggers…"
            : loggerOptions.length > 0
              ? `Logger — ${loggerOptions.length} en la ventana`
              : "Logger — todos"
        }
        allowsCustomValue
        isLoading={loggersQuery.isLoading}
        color={loggerDirty ? "warning" : "default"}
        items={loggerOptions}
        inputValue={text.logger}
        onInputChange={(v) => {
          loggerTextRef.current = v;
          setText((prev) => ({ ...prev, logger: v }));
        }}
        onSelectionChange={(key) => {
          // `null` llega tanto al aceptar un valor fuera de la lista
          // (`allowsCustomValue`) como al limpiar con la X: en los dos casos
          // el texto del input ya es el valor real.
          const value = key == null ? loggerTextRef.current : String(key);
          loggerTextRef.current = value;
          setText((prev) => ({ ...prev, logger: value }));
          commitLogger(value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") commitLogger(loggerTextRef.current);
        }}
        onBlur={() => commitLogger(loggerTextRef.current)}
      >
        {(item) => (
          <AutocompleteItem key={item.logger} textValue={item.logger}>
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate font-mono text-xs">{item.logger}</span>
              {item.count > 0 && (
                <span className="text-[10px] text-default-400 tabular-nums shrink-0">
                  {item.count}
                </span>
              )}
            </div>
          </AutocompleteItem>
        )}
      </Autocomplete>
    </div>
  );
}
