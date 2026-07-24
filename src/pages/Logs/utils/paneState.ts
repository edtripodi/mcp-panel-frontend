import type { LogEnvFilter } from "../../../api/types";
import { parseViewMode } from "../../../components/ViewModeSwitch";
import {
  DEFAULT_LOGS_VIEW,
  DEFAULT_LOG_LEVELS,
  EMPTY_LOGS_FILTERS,
  LOGS_LAYOUT_MODES,
  LOGS_RANGE_PRESETS,
  MAX_LOGS_PANES,
  type LogsFiltersState,
  type LogsLayoutMode,
  type LogsRangePreset,
  type LogsViewState,
} from "../types/filters";
import type { TerminalId, TerminalIdentity } from "../types/terminal";
import { DEFAULT_FEED_ZOOM, isFeedZoom, type LogsFeedZoom } from "./feedZoom";
import { MAX_LOGS_QUERY_TARGETS } from "./serializeFilters";
import {
  defaultTerminalName,
  nextTerminalId,
} from "./terminalIdentity";

// URL ⇄ N terminales — **identidad por ID**, no por posición. La lista `panes=`
// define el orden posicional; los params de cada terminal se indexan por `id`:
//
//   /logs?panes=a,b&env:a=sandbox&src:a=logs.sandbox.gotita.*&level:a=INFO,ERROR
//         &env:b=prod&src:b=logs.prod.boxit_v2.*&level:b=ERROR
//         &name:b=Prod%20errors&min=b&zoom=a
//
// El separador `:` es URL-safe, más legible que `_` y no colisiona con nada del
// schema legacy (`env`, `env2`, `env3`, `env4`), lo que **permite detectar y
// migrar links viejos**: si no hay `panes=` y hay `env`/`envN`, se corre el
// camino de migración una sola vez y se reescribe la URL con el schema nuevo.

/** Estado completo de la consola tal como viaja en la URL. */
export interface LogsUrlState {
  /** Siempre al menos uno; a lo sumo `MAX_LOGS_PANES`. Orden posicional. */
  panes: TerminalIdentity[];
  view: LogsViewState;
}

const ENV_VALUES: readonly string[] = ["sandbox", "prod", "all"];

/** Params por-terminal, con separador `:` entre param e ID. */
const PANE_PARAMS = [
  "env", "preset", "since", "until", "src", "level", "logger", "q", "regex",
  "fs",
] as const;

/** Nombre custom del terminal — separado de `PANE_PARAMS` porque no es filtro
 *  sino identidad. */
const NAME_PARAM = "name";

function csv(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function readParam(sp: URLSearchParams, key: string, id: TerminalId): string | null {
  return sp.get(`${key}:${id}`);
}

function filtersFromUrl(sp: URLSearchParams, id: TerminalId): LogsFiltersState {
  const rawEnv = readParam(sp, "env", id) ?? "";
  const rawPreset = readParam(sp, "preset", id) ?? "";
  // `level` AUSENTE y `level=` VACÍO significan cosas distintas: ausente es
  // "no elegí nada todavía" y cae al default (todos menos DEBUG); vacío es la
  // única forma de decir "destildé todo". Sin esa distinción, cada link viejo
  // sin `?level=` se abriría con el feed en blanco.
  const rawLevels = readParam(sp, "level", id);
  const rawFs = readParam(sp, "fs", id);

  return {
    env: ENV_VALUES.includes(rawEnv)
      ? (rawEnv as LogEnvFilter)
      : EMPTY_LOGS_FILTERS.env,
    preset: LOGS_RANGE_PRESETS.includes(rawPreset as LogsRangePreset)
      ? (rawPreset as LogsRangePreset)
      : EMPTY_LOGS_FILTERS.preset,
    sources: csv(readParam(sp, "src", id) ?? ""),
    levels:
      rawLevels === null
        ? [...DEFAULT_LOG_LEVELS]
        : csv(rawLevels).map((l) => l.toUpperCase()),
    logger: readParam(sp, "logger", id) ?? "",
    q: readParam(sp, "q", id) ?? "",
    regex: readParam(sp, "regex", id) ?? "",
    since: readParam(sp, "since", id) ?? "",
    until: readParam(sp, "until", id) ?? "",
    textZoom: isFeedZoom(rawFs) ? (rawFs as LogsFeedZoom) : DEFAULT_FEED_ZOOM,
  };
}

/** Lee la lista de IDs de `panes=`. Sanitiza: máx `MAX_LOGS_PANES`, dedupea. */
function readPaneIds(sp: URLSearchParams): TerminalId[] {
  const raw = sp.get("panes");
  if (raw == null) return [];
  const seen = new Set<TerminalId>();
  const out: TerminalId[] = [];
  for (const id of csv(raw)) {
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= MAX_LOGS_PANES) break;
  }
  return out;
}

/** Set de IDs minimizados leído de `min=a,c`. */
function readMinimizedSet(sp: URLSearchParams): Set<TerminalId> {
  const raw = sp.get("min");
  if (raw == null) return new Set();
  return new Set(csv(raw));
}

/** Nombre custom del terminal, o `""` si el usuario no lo cambió. */
function readName(sp: URLSearchParams, id: TerminalId): string {
  return sp.get(`${NAME_PARAM}:${id}`) ?? "";
}

/** ¿La URL es legacy (sin `panes=` y con al menos un param del schema viejo)? */
function isLegacyUrl(sp: URLSearchParams): boolean {
  if (sp.has("panes")) return false;
  // Un param sin sufijo (`env`, `src`, `level`, …) es del terminal 1 legacy.
  // Con sufijo numérico (`env2`, `src3`, `level4`) es del 2..4.
  for (const key of PANE_PARAMS) {
    if (sp.has(key)) return true;
    for (let i = 2; i <= MAX_LOGS_PANES; i += 1) {
      if (sp.has(`${key}${i}`)) return true;
    }
  }
  return false;
}

/** Camino legacy: sufijo numérico (`src`, `src2`, `src3`, `src4`). Devuelve
 *  `TerminalIdentity[]` con IDs asignados posicionalmente (`a`..`d`) y nombres
 *  default. La URL se reescribe con el schema nuevo apenas `LogsPage` corre el
 *  próximo `writeState` — no hace falta un efecto dedicado. */
function migrateLegacy(sp: URLSearchParams): {
  panes: TerminalIdentity[];
  zoom: TerminalId | "";
} {
  const LEGACY_IDS: readonly TerminalId[] = ["a", "b", "c", "d"];

  const paneIsPresent = (index: number): boolean => {
    const s = index === 0 ? "" : String(index + 1);
    return PANE_PARAMS.some((key) => sp.get(`${key}${s}`) !== null);
  };

  const paneFromLegacy = (index: number): LogsFiltersState => {
    const s = index === 0 ? "" : String(index + 1);
    const rawEnv = sp.get(`env${s}`) ?? "";
    const rawPreset = sp.get(`preset${s}`) ?? "";
    const rawLevels = sp.get(`level${s}`);
    const rawFs = sp.get(`fs${s}`);
    return {
      env: ENV_VALUES.includes(rawEnv)
        ? (rawEnv as LogEnvFilter)
        : EMPTY_LOGS_FILTERS.env,
      preset: LOGS_RANGE_PRESETS.includes(rawPreset as LogsRangePreset)
        ? (rawPreset as LogsRangePreset)
        : EMPTY_LOGS_FILTERS.preset,
      sources: csv(sp.get(`src${s}`) ?? ""),
      levels:
        rawLevels === null
          ? [...DEFAULT_LOG_LEVELS]
          : csv(rawLevels).map((l) => l.toUpperCase()),
      logger: sp.get(`logger${s}`) ?? "",
      q: sp.get(`q${s}`) ?? "",
      regex: sp.get(`regex${s}`) ?? "",
      since: sp.get(`since${s}`) ?? "",
      until: sp.get(`until${s}`) ?? "",
      textZoom: isFeedZoom(rawFs) ? (rawFs as LogsFeedZoom) : DEFAULT_FEED_ZOOM,
    };
  };

  // El terminal 1 legacy existe siempre; del 2 al 4 solo si tienen params.
  const panes: TerminalIdentity[] = [
    {
      id: LEGACY_IDS[0],
      name: "",
      minimized: false,
      filters: paneFromLegacy(0),
    },
  ];
  for (let i = 1; i < MAX_LOGS_PANES; i += 1) {
    if (!paneIsPresent(i)) break;
    panes.push({
      id: LEGACY_IDS[i],
      name: "",
      minimized: false,
      filters: paneFromLegacy(i),
    });
  }

  // `zoom` legacy era 1-based; se remapea al ID de la posición correspondiente.
  const rawZoom = Number.parseInt(sp.get("zoom") ?? "", 10);
  const zoom: TerminalId | "" =
    Number.isFinite(rawZoom) && rawZoom >= 1 && rawZoom <= panes.length
      ? panes[rawZoom - 1].id
      : "";

  return { panes, zoom };
}

export function logsStateFromUrl(sp: URLSearchParams): LogsUrlState {
  const live = sp.get("live");
  const layout = parseViewMode<LogsLayoutMode>(
    sp.get("ui"),
    DEFAULT_LOGS_VIEW.layout,
    LOGS_LAYOUT_MODES,
  );

  // Legacy: rehidratamos desde el schema sufijado. `LogsPage` reescribirá la
  // URL al schema nuevo en el próximo `writeState` porque `logsStateToUrl`
  // siempre emite `panes=…`.
  if (isLegacyUrl(sp)) {
    const { panes, zoom } = migrateLegacy(sp);
    return {
      panes,
      view: {
        live: live == null ? DEFAULT_LOGS_VIEW.live : live === "1",
        layout,
        zoom,
      },
    };
  }

  const ids = readPaneIds(sp);
  const minimized = readMinimizedSet(sp);

  // Sin `panes=` y sin URL legacy: default de un terminal en blanco.
  const panes: TerminalIdentity[] =
    ids.length === 0
      ? [
          {
            id: "a",
            name: "",
            minimized: false,
            filters: { ...EMPTY_LOGS_FILTERS },
          },
        ]
      : ids.map((id) => ({
          id,
          name: readName(sp, id),
          minimized: minimized.has(id),
          filters: filtersFromUrl(sp, id),
        }));

  // El zoom es un ID: si apunta a un terminal que ya no existe (link viejo o
  // terminal cerrado), cae a "" — la consola no puede quedar maximizada en la
  // nada. Si apunta a uno minimizado, restaurar es asunto del consumidor.
  const rawZoom = sp.get("zoom") ?? "";
  const zoom: TerminalId | "" = panes.some((p) => p.id === rawZoom)
    ? rawZoom
    : "";

  return {
    panes,
    view: {
      live: live == null ? DEFAULT_LOGS_VIEW.live : live === "1",
      layout,
      zoom,
    },
  };
}

/** Único escritor de la URL de `/logs`. Toma las dos mitades juntas a
 *  propósito: construye un `URLSearchParams` nuevo, así que si el view-mode o
 *  la lista de IDs no entraran por parámetro, "Limpiar filtros" se llevaría
 *  puesto el live y el layout. */
export function logsStateToUrl(state: LogsUrlState): URLSearchParams {
  const sp = new URLSearchParams();
  const { panes, view } = state;

  // `panes=` primero y siempre — es lo que hace que `logsStateFromUrl` no
  // rehidrate por el camino legacy en la próxima lectura.
  sp.set("panes", panes.map((p) => p.id).join(","));

  panes.forEach((pane) => {
    const id = pane.id;
    // El env NUNCA es implícito: el server asume `sandbox` si falta y un link
    // compartido tiene que reproducir exactamente lo que veía quien lo mandó.
    sp.set(`env:${id}`, pane.filters.env);
    if (pane.filters.preset !== EMPTY_LOGS_FILTERS.preset) {
      sp.set(`preset:${id}`, pane.filters.preset);
    }
    if (pane.filters.since) sp.set(`since:${id}`, pane.filters.since);
    if (pane.filters.until) sp.set(`until:${id}`, pane.filters.until);
    if (pane.filters.sources.length > 0) {
      sp.set(`src:${id}`, pane.filters.sources.join(","));
    }
    // Siempre explícito, incluso vacío: `level=` es la forma de decir
    // "destildé todos" y distinguirlo de un link que nunca eligió niveles.
    sp.set(`level:${id}`, pane.filters.levels.join(","));
    if (pane.filters.logger) sp.set(`logger:${id}`, pane.filters.logger);
    if (pane.filters.q) sp.set(`q:${id}`, pane.filters.q);
    if (pane.filters.regex) sp.set(`regex:${id}`, pane.filters.regex);
    if (pane.filters.textZoom !== DEFAULT_FEED_ZOOM) {
      sp.set(`fs:${id}`, pane.filters.textZoom);
    }
    // `name:<id>` sólo si el usuario lo cambió del default. Vacío ⇒ se deriva
    // en render con `defaultTerminalName(index)`.
    if (pane.name) sp.set(`name:${id}`, pane.name);
  });

  const minIds = panes.filter((p) => p.minimized).map((p) => p.id);
  if (minIds.length > 0) sp.set("min", minIds.join(","));

  if (view.live !== DEFAULT_LOGS_VIEW.live) sp.set("live", view.live ? "1" : "0");
  if (view.layout !== DEFAULT_LOGS_VIEW.layout) sp.set("ui", view.layout);
  if (view.zoom !== "") sp.set("zoom", view.zoom);
  return sp;
}

// ---- Operaciones sobre el conjunto de terminales -------------------------

export function patchPane(
  state: LogsUrlState,
  id: TerminalId,
  patch: Partial<LogsFiltersState>,
): LogsUrlState {
  const panes = state.panes.map((pane) =>
    pane.id === id ? { ...pane, filters: { ...pane.filters, ...patch } } : pane,
  );
  return { ...state, panes };
}

/** Un terminal nuevo hereda el encuadre del que lo abrió (entorno y ventana)
 *  y arranca sin fuentes: lo único que cambia entre dos terminales del mismo
 *  stack es qué miran, y volver a elegir el entorno cada vez sería trabajo
 *  repetido. */
export function addPane(state: LogsUrlState, fromId?: TerminalId): LogsUrlState {
  if (state.panes.length >= MAX_LOGS_PANES) return state;
  const src =
    (fromId ? state.panes.find((p) => p.id === fromId) : undefined) ??
    state.panes[0];
  const id = nextTerminalId(state.panes.map((p) => p.id));
  const panes = [
    ...state.panes,
    {
      id,
      name: "",
      minimized: false,
      filters: {
        ...EMPTY_LOGS_FILTERS,
        env: src.filters.env,
        preset: src.filters.preset,
        since: src.filters.since,
        until: src.filters.until,
        textZoom: src.filters.textZoom,
      },
    },
  ];
  return { ...state, panes };
}

/** Mover el terminal `from` a la posición del `to`. Semántica de "insertar
 *  antes de": arrastrás `c` sobre `a` y `c` pasa a ocupar la posición de `a`
 *  corriendo a los demás.
 *
 *  El zoom lo sigue al content, no a la posición: es por ID desde el rewrite.
 *  `stackRows` no se reordena porque son fracciones DEL SLOT — arrastrar un
 *  terminal no debe cambiar cuánto alto tiene su nueva casa. */
export function movePane(
  state: LogsUrlState,
  from: TerminalId,
  to: TerminalId,
): LogsUrlState {
  if (from === to) return state;
  const fromIdx = state.panes.findIndex((p) => p.id === from);
  const toIdx = state.panes.findIndex((p) => p.id === to);
  if (fromIdx === -1 || toIdx === -1) return state;
  const panes = [...state.panes];
  const [moved] = panes.splice(fromIdx, 1);
  panes.splice(toIdx, 0, moved);
  return { ...state, panes };
}

/** Cerrar un terminal quita también su `zoom` si lo tenía. La posición del
 *  activo se recalcula en `LogsWorkspace` (es workspace state, no de la URL). */
export function removePane(state: LogsUrlState, id: TerminalId): LogsUrlState {
  if (state.panes.length <= 1) return state;
  const panes = state.panes.filter((p) => p.id !== id);
  const zoom = state.view.zoom === id ? "" : state.view.zoom;
  return { ...state, panes, view: { ...state.view, zoom } };
}

/** Renombrar. Vacío ⇒ vuelve al default derivado de la posición actual (no se
 *  persiste en URL). Se recorta el nombre para evitar URLs con espacios ciegos
 *  y se aplica un techo defensivo (`120` chars) que no se justifica en UX pero
 *  evita el copy-paste accidental de un texto entero. */
export function renamePane(
  state: LogsUrlState,
  id: TerminalId,
  name: string,
): LogsUrlState {
  const trimmed = name.trim().slice(0, 120);
  const panes = state.panes.map((pane) =>
    pane.id === id ? { ...pane, name: trimmed } : pane,
  );
  return { ...state, panes };
}

/** Set/unset del flag `minimized` de un terminal. Mutuamente excluyente con
 *  el zoom: si se minimiza el terminal zoomed, sale del zoom. Si un
 *  minimizado pasa a ser el activo del zoom, se restaura. */
export function setMinimized(
  state: LogsUrlState,
  id: TerminalId,
  minimized: boolean,
): LogsUrlState {
  const panes = state.panes.map((pane) =>
    pane.id === id ? { ...pane, minimized } : pane,
  );
  const zoom = minimized && state.view.zoom === id ? "" : state.view.zoom;
  return { ...state, panes, view: { ...state.view, zoom } };
}

/** Presupuesto de requests paralelos del histórico **repartido entre los
 *  terminales**: con cuatro terminales a 12 targets cada uno serían hasta 48
 *  requests en paralelo por refresh. Nunca baja de 2 — con 1 el colapso a
 *  nivel service haría inútil cualquier selección mixta. */
export function targetBudget(paneCount: number): number {
  return Math.max(2, Math.floor(MAX_LOGS_QUERY_TARGETS / Math.max(1, paneCount)));
}

/** Nombre efectivo (custom o default por posición). Consumidores lo usan
 *  cuando necesitan pintar la barra sin renderizarla — la barra misma lo
 *  puede derivar sola. */
export function effectiveTerminalName(
  pane: TerminalIdentity,
  index: number,
): string {
  return pane.name || defaultTerminalName(index + 1);
}
