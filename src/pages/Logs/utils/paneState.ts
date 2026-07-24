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
import { DEFAULT_FEED_ZOOM, isFeedZoom, type LogsFeedZoom } from "./feedZoom";
import { MAX_LOGS_QUERY_TARGETS } from "./serializeFilters";

// URL ⇄ N terminales. La consola es un multiplexor: lo que hasta el #2249 era
// "los filtros de la página" son los filtros de UN terminal, y hay hasta
// cuatro. Desde el #2250 eso incluye **entorno y ventana**: cada terminal se
// encuadra solo.
//
// **Sufijo numérico** (`src`, `src2`, `src3`, `src4`) y no un separador dentro
// de un solo param: es legible a ojo, no tiene problemas de escaping (un `;`
// se rompe apenas el texto buscado lo contiene) y — lo que más importa — **un
// link viejo de un solo terminal sigue funcionando tal cual**, porque el
// terminal 1 no lleva sufijo. La cantidad de terminales se DERIVA de qué
// sufijos están presentes; no hay un `panes=N` que pueda mentir.

/** Estado completo de la consola tal como viaja en la URL. */
export interface LogsUrlState {
  /** Siempre al menos uno; a lo sumo `MAX_LOGS_PANES`. */
  panes: LogsFiltersState[];
  view: LogsViewState;
}

const ENV_VALUES: readonly string[] = ["sandbox", "prod", "all"];

/** Params que pertenecen a un terminal. El orden importa sólo para leer. */
const PANE_KEYS = [
  "env", "preset", "since", "until", "src", "level", "logger", "q", "regex",
  "fs",
] as const;

/** Sufijo de los params de un terminal. El primero no lleva. */
function suffix(index: number): string {
  return index === 0 ? "" : String(index + 1);
}

function csv(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function paneFromUrl(sp: URLSearchParams, index: number): LogsFiltersState {
  const s = suffix(index);
  const rawEnv = sp.get(`env${s}`) ?? "";
  const rawPreset = sp.get(`preset${s}`) ?? "";
  // `level` AUSENTE y `level=` VACÍO significan cosas distintas: ausente es
  // "no elegí nada todavía" y cae al default (todos menos DEBUG); vacío es la
  // única forma de decir "destildé todo". Sin esa distinción, cada link viejo
  // sin `?level=` se abriría con el feed en blanco.
  const rawLevels = sp.get(`level${s}`);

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
    textZoom: isFeedZoom(sp.get(`fs${s}`)) ? (sp.get(`fs${s}`) as LogsFeedZoom) : DEFAULT_FEED_ZOOM,
  };
}

/** ¿Hay algún param de este terminal en la URL? Es lo que define cuántos
 *  terminales hay: un terminal existe porque alguien lo configuró. */
function paneIsPresent(sp: URLSearchParams, index: number): boolean {
  const s = suffix(index);
  return PANE_KEYS.some((key) => sp.get(`${key}${s}`) !== null);
}

function clampPaneId(raw: string | null, count: number, fallback: number) {
  const n = Number.parseInt(raw ?? "", 10);
  if (!Number.isFinite(n) || n < 1 || n > count) return fallback;
  return n;
}

/** ¿La URL trae algún parámetro de terminal? Es lo que distingue un
 *  deep-link de un `/logs` pelado, y por lo tanto si corresponde sembrar
 *  desde lo guardado (ver `utils/filtersStorage.ts`). */
export function urlHasPaneParams(sp: URLSearchParams): boolean {
  for (let i = 0; i < MAX_LOGS_PANES; i += 1) {
    if (paneIsPresent(sp, i)) return true;
  }
  return false;
}

export function logsStateFromUrl(sp: URLSearchParams): LogsUrlState {
  // El terminal 1 existe siempre; del 2 en adelante, sólo si tiene params.
  const panes: LogsFiltersState[] = [paneFromUrl(sp, 0)];
  for (let i = 1; i < MAX_LOGS_PANES; i += 1) {
    if (!paneIsPresent(sp, i)) break;
    panes.push(paneFromUrl(sp, i));
  }

  const live = sp.get("live");

  const view: LogsViewState = {
    live: live == null ? DEFAULT_LOGS_VIEW.live : live === "1",
    layout: parseViewMode<LogsLayoutMode>(
      sp.get("ui"),
      DEFAULT_LOGS_VIEW.layout,
      LOGS_LAYOUT_MODES,
    ),
    // `zoom=0` es "ninguno", y un id que ya no existe (se cerró el terminal
    // maximizado) también: si no, la consola quedaría maximizada en la nada.
    zoom: clampPaneId(sp.get("zoom"), panes.length, 0),
  };

  return { panes, view };
}

/** Único escritor de la URL de `/logs`. Toma las dos mitades juntas a
 *  propósito: construye un `URLSearchParams` nuevo, así que si el view-mode
 *  no entrara por parámetro, "Limpiar filtros" se llevaría puesto el live y
 *  el layout. */
export function logsStateToUrl(state: LogsUrlState): URLSearchParams {
  const sp = new URLSearchParams();
  const { panes, view } = state;

  panes.forEach((pane, index) => {
    const s = suffix(index);
    // El env NUNCA es implícito: el server asume `sandbox` si falta y un link
    // compartido tiene que reproducir exactamente lo que veía quien lo mandó.
    sp.set(`env${s}`, pane.env);
    if (pane.preset !== EMPTY_LOGS_FILTERS.preset) {
      sp.set(`preset${s}`, pane.preset);
    }
    if (pane.since) sp.set(`since${s}`, pane.since);
    if (pane.until) sp.set(`until${s}`, pane.until);
    if (pane.sources.length > 0) sp.set(`src${s}`, pane.sources.join(","));
    // Siempre explícito, incluso vacío: `level=` es la forma de decir
    // "destildé todos" y distinguirlo de un link que nunca eligió niveles.
    sp.set(`level${s}`, pane.levels.join(","));
    if (pane.logger) sp.set(`logger${s}`, pane.logger);
    if (pane.q) sp.set(`q${s}`, pane.q);
    if (pane.regex) sp.set(`regex${s}`, pane.regex);
    if (pane.textZoom !== DEFAULT_FEED_ZOOM) sp.set(`fs${s}`, pane.textZoom);
  });

  if (view.live !== DEFAULT_LOGS_VIEW.live) sp.set("live", view.live ? "1" : "0");
  if (view.layout !== DEFAULT_LOGS_VIEW.layout) sp.set("ui", view.layout);
  if (view.zoom !== 0) sp.set("zoom", String(view.zoom));
  return sp;
}

// ---- Operaciones sobre el conjunto de terminales -------------------------

export function patchPane(
  state: LogsUrlState,
  paneId: number,
  patch: Partial<LogsFiltersState>,
): LogsUrlState {
  const panes = state.panes.map((pane, index) =>
    index === paneId - 1 ? { ...pane, ...patch } : pane,
  );
  return { ...state, panes };
}

/** Un terminal nuevo hereda el encuadre del que lo abrió (entorno y ventana)
 *  y arranca sin fuentes: lo único que cambia entre dos terminales del mismo
 *  stack es qué miran, y volver a elegir el entorno cada vez sería trabajo
 *  repetido. */
export function addPane(state: LogsUrlState, fromPaneId = 1): LogsUrlState {
  if (state.panes.length >= MAX_LOGS_PANES) return state;
  const src = state.panes[fromPaneId - 1] ?? state.panes[0];
  const panes = [
    ...state.panes,
    {
      ...EMPTY_LOGS_FILTERS,
      env: src.env,
      preset: src.preset,
      since: src.since,
      until: src.until,
      textZoom: src.textZoom,
    },
  ];
  return { ...state, panes };
}

/** Cerrar un terminal renumera los que siguen — el `[3]` pasa a ser `[2]`.
 *  Es la misma promesa que hace la URL sufijada, y por eso el zoom se
 *  recalcula acá y no en el consumidor. */
export function removePane(state: LogsUrlState, paneId: number): LogsUrlState {
  if (state.panes.length <= 1) return state;
  const panes = state.panes.filter((_, index) => index !== paneId - 1);
  const shiftZoom = (id: number) => {
    if (id === 0 || id === paneId) return 0;
    return id > paneId ? id - 1 : id;
  };
  return {
    ...state,
    panes,
    view: { ...state.view, zoom: shiftZoom(state.view.zoom) },
  };
}

/** Presupuesto de requests paralelos del histórico **repartido entre los
 *  terminales**: con cuatro terminales a 12 targets cada uno serían hasta 48
 *  requests en paralelo por refresh. Nunca baja de 2 — con 1 el colapso a
 *  nivel service haría inútil cualquier selección mixta. */
export function targetBudget(paneCount: number): number {
  return Math.max(2, Math.floor(MAX_LOGS_QUERY_TARGETS / Math.max(1, paneCount)));
}
