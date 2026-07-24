import { Button } from "@heroui/button";
import { Input } from "@heroui/input";
import { useQuery } from "@tanstack/react-query";
import { RotateCcw, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { LogEnvFilter, LogLevel, ResponseFuentesLogs } from "../../../api/types";
import { getBuscarLogs } from "../../../api/logsClient";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import {
  SearchModeSelector, type SearchMode,
} from "../../../components/SearchModeSelector";
import SelectorRangoHoras from "../../../components/SelectorRangoHoras/SelectorRangoHoras";
import { formatearRangoVisual } from "../../../components/SelectorRangoHoras/utils/rangoHoras";
import {
  DEFAULT_LOG_LEVELS,
  LOGS_RANGE_LABELS,
  envsForFilter,
  hasActiveLogsFilters,
  type LogsFiltersState,
} from "../types/filters";
import { LOG_LEVEL_OPTIONS, levelMeta } from "../utils/levelMeta";
import {
  filtersToCatalogParams,
  resolveLogsRange,
  selectionToQueryPlan,
} from "../utils/serializeFilters";
import { describeSelection } from "../utils/sourceSelection";
import { MenuBar, MenuBarItem, MenuItem } from "./LogsMenuBar";
import { LogsSourcesMenu } from "./LogsSourcesMenu";

export interface LogsFilterBarProps {
  /** Número visible del terminal, mostrado como `[N]` a la izquierda. Label
   *  puro — desde Fase 3 el drag&drop del reorden vive en la barra de
   *  ventana (`LogsTerminalWindowBar`), no acá. */
  index: number;
  /** Cuántos terminales hay en total. Se usa para el `title` del `[N]`. */
  paneCount?: number;
  /** El overlay global está pisando algo de estos filtros. La barra sigue
   *  mostrando los filtros propios del terminal (para no perder de vista lo
   *  que hay guardado) pero avisa con un chip que **NO** son los que están
   *  actuando. */
  overlayActive?: boolean;
  filters: LogsFiltersState;
  onPatch: (patch: Partial<LogsFiltersState>) => void;
  /** Reset de los filtros narrow del terminal (niveles al default,
   *  logger/búsqueda/rango vacíos), además de despausar. Lo implementa el
   *  panel — la barra sólo dibuja el botón cuando hay algo que limpiar. */
  onResetFilters?: () => void;
  /** Catálogo de fuentes del entorno de ESTE terminal. */
  sources: ResponseFuentesLogs | undefined;
  sourcesLoading: boolean;
  sourcesError: unknown;
  /** Ancla del muestreo del catálogo de loggers. */
  anchorMs: number;
  /** Contenido del menú **Preferencias**: lo que antes era la hilera de icon
   *  buttons. Lo arma el terminal (`LogsPreferencesMenu`) porque los handlers
   *  son suyos; la barra sólo le da el título y el panel. */
  preferences?: React.ReactNode;
  /** Los dos botones que no van al menú: tail en vivo y pausa. */
  actions?: React.ReactNode;
}

/** Líneas que se muestrean para armar la lista de loggers. */
const LOGGER_SAMPLE_LIMIT = 500;

const SEARCH_MODES: readonly SearchMode[] = ["q", "regex"];
const SEARCH_LABELS: Partial<Record<SearchMode, string>> = {
  q: "Texto",
  regex: "Regex",
};

const ENV_OPTIONS: readonly { key: LogEnvFilter; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "sandbox", label: "Sandbox" },
  { key: "prod", label: "Producción" },
];

/** Barra de filtros de UN terminal, con forma de **barra de menú de
 *  aplicación de escritorio**: títulos que despliegan (Entorno, Contenedores,
 *  Niveles, Logger), y a la derecha el buscador y el selector de ventana.
 *
 *  **Es el componente que hace que cada terminal sea independiente**: se monta
 *  una vez por terminal y todo lo que edita es de ese terminal y de ningún
 *  otro. Por eso no recibe nada del workspace más que su índice — si tuviera
 *  que saber cuál es el terminal "enfocado" volveríamos a la columna
 *  compartida que este rediseño vino a sacar.
 *
 *  Los paneles se rendean **sólo mientras están abiertos**, así que el
 *  muestreo de loggers de cada terminal no se dispara hasta que alguien va a
 *  elegir uno. */
export function LogsFilterBar({
  index, paneCount = 1, overlayActive = false, filters, onPatch,
  onResetFilters, sources, sourcesLoading, sourcesError, anchorMs, preferences,
  actions,
}: LogsFilterBarProps) {
  const hasNarrowRange =
    filters.preset === "custom" && (filters.since !== "" || filters.until !== "");
  const canReset = hasActiveLogsFilters(filters) || hasNarrowRange;
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [text, setText] = useState({ search: filters.regex || filters.q });
  const [mode, setMode] = useState<SearchMode>(filters.regex ? "regex" : "q");

  // Reconciliación con la URL: deep-link o browser-back cambian el valor
  // committed sin pasar por el input.
  useEffect(() => {
    setText({ search: filters.regex || filters.q });
    if (filters.regex) setMode("regex");
    else if (filters.q) setMode("q");
  }, [filters.q, filters.regex]);

  const commitSearch = (value: string, nextMode: SearchMode) => {
    // Sólo uno de los dos params viaja: el server los acepta juntos, pero
    // combinarlos desde un único input sería mentirle al usuario sobre qué
    // está aplicando.
    const patch =
      nextMode === "regex" ? { regex: value, q: "" } : { q: value, regex: "" };
    if (patch.q !== filters.q || patch.regex !== filters.regex) onPatch(patch);
  };

  const searchDirty =
    text.search !== (mode === "regex" ? filters.regex : filters.q);

  const envs = envsForFilter(filters.env);
  const envLabel =
    ENV_OPTIONS.find((o) => o.key === filters.env)?.label ?? filters.env;

  return (
    <div className="flex-shrink-0 flex items-center gap-1.5 min-w-0 overflow-hidden">
      {/* Posicional puro — el drag del reorden ahora vive en la barra de
          ventana del terminal (`LogsTerminalWindowBar`). Antes era el handle
          arrastrable; ese rol se movió por convención de escritorio. */}
      <span
        aria-label={`Terminal ${index}`}
        title={
          paneCount > 1
            ? `Terminal ${index} — arrastrá desde la barra de arriba para moverlo`
            : `Terminal ${index}`
        }
        className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-default-500 select-none"
      >
        [{index}]
      </span>

      <MenuBar open={openMenu} onOpenChange={setOpenMenu}>
        <MenuBarItem
          id="env"
          label="Entorno"
          value={envLabel}
          open={openMenu}
          onOpenChange={setOpenMenu}
          panelClass="min-w-[180px]"
        >
          {/* Excluyentes: es el eje que particiona topics y particiones en el
              contrato, así que se comportan como radios y no como casillas. */}
          {ENV_OPTIONS.map((o) => (
            <MenuItem
              key={o.key}
              label={o.label}
              checked={filters.env === o.key}
              onSelect={() => {
                onPatch({ env: o.key });
                setOpenMenu(null);
              }}
            />
          ))}
        </MenuBarItem>

        <MenuBarItem
          id="sources"
          label="Contenedores"
          value={filters.sources.length > 0 ? describeSelection(filters.sources) : undefined}
          needsAttention={filters.sources.length === 0}
          open={openMenu}
          onOpenChange={setOpenMenu}
          panelClass="min-w-[240px]"
        >
          <LogsSourcesMenu
            data={sources}
            isLoading={sourcesLoading}
            error={sourcesError}
            envs={envs}
            selection={filters.sources}
            onChange={(next) => onPatch({ sources: next })}
          />
        </MenuBarItem>

        <MenuBarItem
          id="levels"
          label="Niveles"
          value={levelLabel(filters.levels)}
          needsAttention={filters.levels.length === 0}
          open={openMenu}
          onOpenChange={setOpenMenu}
          panelClass="min-w-[200px]"
        >
          <LevelsMenu
            levels={filters.levels}
            onChange={(next) => onPatch({ levels: next })}
          />
        </MenuBarItem>

        <MenuBarItem
          id="logger"
          label="Logger"
          value={filters.logger || undefined}
          open={openMenu}
          onOpenChange={setOpenMenu}
          panelClass="min-w-[320px]"
        >
          <LoggerMenu
            filters={filters}
            anchorMs={anchorMs}
            onSelect={(logger) => {
              onPatch({ logger });
              setOpenMenu(null);
            }}
          />
        </MenuBarItem>

        {preferences && (
          <MenuBarItem
            id="prefs"
            label="Preferencias"
            open={openMenu}
            onOpenChange={setOpenMenu}
            panelClass="min-w-[240px]"
          >
            {preferences}
          </MenuBarItem>
        )}
      </MenuBar>

      {overlayActive && (
        // Con el overlay global prendido, los filtros del terminal siguen a
        // la vista pero NO son los que están corriendo. Un chip inline lo
        // aclara sin duplicar la información — el detalle vive en la barra
        // global de arriba, que es donde se apaga.
        <span
          className="shrink-0 rounded px-1.5 py-0.5 bg-primary-100 text-primary text-[10px] uppercase tracking-wide"
          title="El overlay global está pisando algunos filtros de este terminal — mirá la barra Global arriba para verlos o apagarlos."
        >
          Overlay
        </span>
      )}

      {/* Buscador: aparte de los menús, como pidió el diseño. */}
      <div className="min-w-[120px] max-w-[260px] flex-1">
        <Input
          size="sm"
          variant="bordered"
          classNames={{ inputWrapper: "h-7 min-h-7", input: "text-xs" }}
          aria-label={
            mode === "regex"
              ? "Buscar por expresión regular POSIX"
              : "Buscar texto en el mensaje"
          }
          placeholder={mode === "regex" ? "POSIX — Enter" : "Buscar — Enter"}
          color={searchDirty ? "warning" : "default"}
          value={text.search}
          onValueChange={(v) => setText({ search: v })}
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
              onChange={(next) => {
                setMode(next);
                if (text.search) commitSearch(text.search, next);
              }}
              labels={SEARCH_LABELS}
              modes={SEARCH_MODES}
            />
          }
          endContent={
            text.search ? (
              <button
                type="button"
                aria-label="Limpiar la búsqueda"
                onClick={() => {
                  setText({ search: "" });
                  commitSearch("", mode);
                }}
                className="text-default-400 hover:text-foreground rounded outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <X size={12} />
              </button>
            ) : (
              <Search size={12} className="text-default-400" />
            )
          }
        />
      </div>

      {/* La ventana temporal va icon-only al lado del buscador: es un ajuste
          puntual, no algo que se navegue como un menú. El label al costado
          evita tener que abrir el popover (o esperar el tooltip) para saber
          qué ventana se está mirando. */}
      <span className="shrink-0 flex items-center gap-1">
        <SelectorRangoHoras
          iconOnly
          periodo={filters.preset}
          desde={filters.since}
          hasta={filters.until}
          onChange={(preset, desde, hasta) =>
            onPatch({ preset, since: desde, until: hasta })
          }
          onReset={() => onPatch({ preset: "1h", since: "", until: "" })}
        />
        <span className="max-w-[150px] truncate font-mono text-[11px] text-default-500">
          {rangeLabel(filters)}
        </span>
      </span>

      {canReset && onResetFilters && (
        // Sólo aparece cuando hay algo que limpiar. El icon-only mantiene la
        // barra de menú compacta; el tooltip explica el alcance ("niveles,
        // logger, búsqueda y rango" → no toca env ni contenedores, que son
        // el encuadre del terminal). Limpiar también despausa: la pausa la
        // había puesto justamente el filtro que ahora se está sacando.
        <AppTooltip
          variant="action"
          title="Limpiar filtros de este terminal: niveles, logger, búsqueda y rango"
        >
          <span className="shrink-0 inline-flex">
            <Button
              isIconOnly
              size="sm"
              variant="light"
              color="danger"
              aria-label="Limpiar filtros del terminal"
              onPress={onResetFilters}
            >
              <RotateCcw size={14} />
            </Button>
          </span>
        </AppTooltip>
      )}

      <div className="ml-auto shrink-0 flex items-center gap-1">{actions}</div>
    </div>
  );
}

/** La ventana elegida, para el label de al lado del reloj. Con un preset se
 *  dice por su nombre (`1 hora`); con un rango a mano, `dd/mm HH:mm` en las
 *  dos puntas — el mismo formato que muestra el trigger del selector, así
 *  quien mira el label ve **exactamente** el mismo texto que eligió (con
 *  `dd/mm` se perdía la hora, que es el motivo por el que se abre el editor). */
function rangeLabel(f: LogsFiltersState): string {
  if (f.preset !== "custom") return LOGS_RANGE_LABELS[f.preset];
  const desde = formatearRangoVisual(f.since);
  const hasta = formatearRangoVisual(f.until);
  if (desde && hasta) return `${desde} → ${hasta}`;
  if (desde) return `desde ${desde}`;
  if (hasta) return `hasta ${hasta}`;
  return "rango a medida";
}

/** `INFO,WARNING,ERROR,CRITICAL` en una etiqueta que entre en la barra. */
function levelLabel(levels: readonly string[]): string {
  if (levels.length === 0) return "ninguno";
  if (levels.length === LOG_LEVEL_OPTIONS.length) return "todos";
  const isDefault =
    levels.length === DEFAULT_LOG_LEVELS.length &&
    DEFAULT_LOG_LEVELS.every((l) => levels.includes(l));
  if (isDefault) return "sin debug";
  if (levels.length <= 2) return levels.join(", ");
  return `${levels.length} niveles`;
}

interface LevelsMenuProps {
  levels: readonly string[];
  onChange: (next: string[]) => void;
}

/** Niveles como opciones checkeables, con su "Seleccionar todos" primero.
 *
 *  DEBUG es **una opción más**: viene destildado por default porque el bus lo
 *  manda y en sandbox es casi todo ruido de `daphne.http_protocol`, pero
 *  marcarlo no tiene ninguna ceremonia especial. */
function LevelsMenu({ levels, onChange }: LevelsMenuProps) {
  const all = LOG_LEVEL_OPTIONS;
  const allChecked = levels.length === all.length;
  const someChecked = levels.length > 0 && !allChecked;

  const toggle = (level: LogLevel) =>
    onChange(
      levels.includes(level)
        ? levels.filter((l) => l !== level)
        : [...levels, level],
    );

  return (
    <>
      <MenuItem
        label="Seleccionar todos"
        checked={allChecked ? true : someChecked ? "mixed" : false}
        onSelect={() => onChange(allChecked ? [] : [...all])}
        dividerAfter
        strong
      />
      {all.map((level) => (
        <MenuItem
          key={level}
          label={level}
          checked={levels.includes(level)}
          className={levelMeta(level).text}
          onSelect={() => toggle(level)}
        />
      ))}
      {levels.length === 0 && (
        <p className="px-2 pt-1.5 text-[11px] text-warning max-w-[200px]">
          Sin ningún nivel marcado el terminal no muestra líneas.
        </p>
      )}
    </>
  );
}

interface LoggerMenuProps {
  filters: LogsFiltersState;
  anchorMs: number;
  onSelect: (logger: string) => void;
}

/** Todos los loggers disponibles en la ventana del terminal.
 *
 *  El MCP no expone endpoint de loggers (`/logs/sources` llega hasta
 *  `(env, kind, slug, component)`), así que la lista sale de una **muestra**
 *  de líneas de las fuentes elegidas, ordenada por frecuencia. La query no
 *  manda `logger`/`level`/`q`/`regex` a propósito: si los mandara, elegir un
 *  logger colapsaría la lista a ese mismo. */
function LoggerMenu({ filters, anchorMs, onSelect }: LoggerMenuProps) {
  const queryPlan = useMemo(
    () => selectionToQueryPlan(filters.sources),
    [filters.sources],
  );
  const range = useMemo(
    () => resolveLogsRange(filters, anchorMs),
    [filters, anchorMs],
  );

  const loggersQuery = useQuery({
    queryKey: [
      "getBuscarLogs",
      "loggers",
      {
        env: filters.env,
        targets: queryPlan.targets,
        since: range.since ?? "",
        until: range.until ?? "",
      },
    ],
    queryFn: () =>
      Promise.all(
        queryPlan.targets.map((t) =>
          getBuscarLogs(
            filtersToCatalogParams(filters, t, range, LOGGER_SAMPLE_LIMIT),
          ),
        ),
      ),
    enabled: queryPlan.targets.length > 0,
    staleTime: 60_000,
  });

  const options = useMemo(() => {
    const counts = new Map<string, number>();
    for (const page of loggersQuery.data ?? []) {
      for (const line of page?.logs ?? []) {
        if (!line?.logger) continue;
        counts.set(line.logger, (counts.get(line.logger) ?? 0) + 1);
      }
    }
    // El valor activo siempre está en la lista, aunque no haya aparecido en la
    // muestra (deep-link a un logger de una ventana vieja).
    if (filters.logger && !counts.has(filters.logger)) {
      counts.set(filters.logger, 0);
    }
    return Array.from(counts.entries())
      .map(([logger, count]) => ({ logger, count }))
      .sort((a, b) => b.count - a.count || a.logger.localeCompare(b.logger));
  }, [loggersQuery.data, filters.logger]);

  if (queryPlan.targets.length === 0) {
    return (
      <p className="px-2 py-1.5 text-xs text-default-500 max-w-[280px]">
        Elegí contenedores primero: los loggers salen de una muestra de sus
        líneas.
      </p>
    );
  }

  if (loggersQuery.isLoading) {
    return (
      <p className="px-2 py-1.5 text-xs text-default-500">Buscando loggers…</p>
    );
  }

  return (
    <>
      <MenuItem
        label="Todos los loggers"
        checked={filters.logger === ""}
        onSelect={() => onSelect("")}
        dividerAfter
        strong
      />
      <div className="max-h-[50vh] overflow-y-auto">
        {options.length === 0 ? (
          <p className="px-2 py-1.5 text-xs text-default-500 max-w-[280px]">
            Ninguna línea de la ventana trae logger. Ampliá el rango o elegí
            otro contenedor.
          </p>
        ) : (
          options.map((o) => (
            <MenuItem
              key={o.logger}
              label={o.logger}
              checked={filters.logger === o.logger}
              hint={o.count > 0 ? String(o.count) : undefined}
              onSelect={() => onSelect(o.logger)}
            />
          ))
        )}
      </div>
    </>
  );
}
