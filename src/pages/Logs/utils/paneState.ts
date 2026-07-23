import type { LogEnvFilter } from "../../../api/types";
import {
  parseViewMode,
} from "../../../components/ViewModeSwitch";
import {
  DEFAULT_LOGS_VIEW,
  EMPTY_GLOBAL_FILTERS,
  EMPTY_PANE_FILTERS,
  LOGS_LAYOUT_MODES,
  LOGS_RANGE_PRESETS,
  MAX_LOGS_PANES,
  type LogsFiltersState,
  type LogsGlobalFilters,
  type LogsLayoutMode,
  type LogsPaneFilters,
  type LogsRangePreset,
  type LogsViewState,
} from "../types/filters";
import { MAX_LOGS_QUERY_TARGETS } from "./serializeFilters";

// URL ⇄ N terminales. La consola es un multiplexor: lo que hasta la fase 5a
// era "los filtros de la página" ahora son los filtros de UN terminal, y
// hay hasta cuatro.
//
// **Sufijo numérico** (`src`, `src2`, `src3`, `src4`) y no un separador
// dentro de un solo param: es legible a ojo, no tiene problemas de escaping
// (un `;` se rompe apenas el texto buscado lo contiene) y — lo que más
// importa — **un link viejo de un solo terminal sigue funcionando tal cual**,
// porque el terminal 1 no lleva sufijo. La cantidad de terminales se DERIVA
// de qué sufijos están presentes; no hay un `panes=N` que pueda mentir.

/** Estado completo de la consola tal como viaja en la URL. */
export interface LogsUrlState {
  global: LogsGlobalFilters;
  /** Siempre al menos uno; a lo sumo `MAX_LOGS_PANES`. */
  panes: LogsPaneFilters[];
  view: LogsViewState;
}

const ENV_VALUES: readonly string[] = ["sandbox", "prod", "all"];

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

function paneFromUrl(sp: URLSearchParams, index: number): LogsPaneFilters {
  const s = suffix(index);
  return {
    sources: csv(sp.get(`src${s}`) ?? ""),
    levels: csv(sp.get(`level${s}`) ?? "").map((l) => l.toUpperCase()),
    logger: sp.get(`logger${s}`) ?? "",
    q: sp.get(`q${s}`) ?? "",
    regex: sp.get(`regex${s}`) ?? "",
  };
}

/** ¿Hay algún param de este terminal en la URL? Es lo que define cuántos
 *  terminales hay: un terminal existe porque alguien lo configuró. */
function paneIsPresent(sp: URLSearchParams, index: number): boolean {
  const s = suffix(index);
  return ["src", "level", "logger", "q", "regex"].some(
    (key) => sp.get(`${key}${s}`) !== null,
  );
}

function clampPaneId(raw: string | null, count: number, fallback: number) {
  const n = Number.parseInt(raw ?? "", 10);
  if (!Number.isFinite(n) || n < 1 || n > count) return fallback;
  return n;
}

export function logsStateFromUrl(sp: URLSearchParams): LogsUrlState {
  const rawEnv = sp.get("env") ?? "";
  const global: LogsGlobalFilters = {
    env: ENV_VALUES.includes(rawEnv)
      ? (rawEnv as LogEnvFilter)
      : EMPTY_GLOBAL_FILTERS.env,
    since: sp.get("since") ?? "",
    until: sp.get("until") ?? "",
  };

  // El terminal 1 existe siempre; del 2 en adelante, sólo si tiene params.
  const panes: LogsPaneFilters[] = [paneFromUrl(sp, 0)];
  for (let i = 1; i < MAX_LOGS_PANES; i += 1) {
    if (!paneIsPresent(sp, i)) break;
    panes.push(paneFromUrl(sp, i));
  }

  const rawPreset = sp.get("preset") ?? "";
  const live = sp.get("live");
  const tree = sp.get("tree");
  const debug = sp.get("debug");

  const view: LogsViewState = {
    preset: LOGS_RANGE_PRESETS.includes(rawPreset as LogsRangePreset)
      ? (rawPreset as LogsRangePreset)
      : DEFAULT_LOGS_VIEW.preset,
    live: live == null ? DEFAULT_LOGS_VIEW.live : live === "1",
    tree: tree == null ? DEFAULT_LOGS_VIEW.tree : tree === "1",
    debug: debug == null ? DEFAULT_LOGS_VIEW.debug : debug === "1",
    layout: parseViewMode<LogsLayoutMode>(
      sp.get("ui"),
      DEFAULT_LOGS_VIEW.layout,
      LOGS_LAYOUT_MODES,
    ),
    focus: clampPaneId(sp.get("focus"), panes.length, DEFAULT_LOGS_VIEW.focus),
    // `zoom=0` es "ninguno", y un id que ya no existe (se cerró el terminal
    // maximizado) también: si no, la consola quedaría maximizada en la nada.
    zoom: clampPaneId(sp.get("zoom"), panes.length, 0),
  };

  return { global, panes, view };
}

/** Único escritor de la URL de `/logs`. Toma las tres mitades juntas a
 *  propósito: construye un `URLSearchParams` nuevo, así que si el view-mode
 *  no entrara por parámetro, "Limpiar filtros" se llevaría puesto el preset,
 *  el live y el layout. */
export function logsStateToUrl(state: LogsUrlState): URLSearchParams {
  const sp = new URLSearchParams();
  const { global, panes, view } = state;

  // El env NUNCA es implícito: el server asume `sandbox` si falta y un link
  // compartido tiene que reproducir exactamente lo que veía quien lo mandó.
  sp.set("env", global.env);
  if (global.since) sp.set("since", global.since);
  if (global.until) sp.set("until", global.until);

  panes.forEach((pane, index) => {
    const s = suffix(index);
    if (pane.sources.length > 0) sp.set(`src${s}`, pane.sources.join(","));
    if (pane.levels.length > 0) sp.set(`level${s}`, pane.levels.join(","));
    if (pane.logger) sp.set(`logger${s}`, pane.logger);
    if (pane.q) sp.set(`q${s}`, pane.q);
    if (pane.regex) sp.set(`regex${s}`, pane.regex);
    // Un terminal recién abierto no tiene ningún filtro, así que no dejaría
    // rastro en la URL y al releerla se perdería. El `src<N>=` vacío lo
    // sostiene; el terminal 1 no lo necesita porque existe siempre.
    const isEmpty =
      pane.sources.length === 0 &&
      pane.levels.length === 0 &&
      !pane.logger &&
      !pane.q &&
      !pane.regex;
    if (index > 0 && isEmpty) sp.set(`src${s}`, "");
  });

  if (view.preset !== DEFAULT_LOGS_VIEW.preset) sp.set("preset", view.preset);
  if (view.live !== DEFAULT_LOGS_VIEW.live) sp.set("live", view.live ? "1" : "0");
  if (view.tree !== DEFAULT_LOGS_VIEW.tree) sp.set("tree", view.tree ? "1" : "0");
  if (view.debug !== DEFAULT_LOGS_VIEW.debug) sp.set("debug", view.debug ? "1" : "0");
  if (view.layout !== DEFAULT_LOGS_VIEW.layout) sp.set("ui", view.layout);
  if (view.focus !== DEFAULT_LOGS_VIEW.focus) sp.set("focus", String(view.focus));
  if (view.zoom !== 0) sp.set("zoom", String(view.zoom));
  return sp;
}

// ---- Operaciones sobre el conjunto de terminales -------------------------

/** Reparte un patch de filtros efectivos entre lo global y el terminal que
 *  corresponda. Los tres controles globales (`env`, `since`, `until`) y los
 *  cinco por terminal salen del MISMO bloque de UI, así que el ruteo vive
 *  acá y no en cada handler. */
export function patchFilters(
  state: LogsUrlState,
  paneId: number,
  patch: Partial<LogsFiltersState>,
): LogsUrlState {
  const { env, since, until, ...paneKeys } = patch;
  const global: LogsGlobalFilters = {
    env: env ?? state.global.env,
    since: since ?? state.global.since,
    until: until ?? state.global.until,
  };
  const panes = state.panes.map((pane, index) =>
    index === paneId - 1 ? { ...pane, ...paneKeys } : pane,
  );
  return { ...state, global, panes };
}

export function addPane(state: LogsUrlState): LogsUrlState {
  if (state.panes.length >= MAX_LOGS_PANES) return state;
  const panes = [...state.panes, { ...EMPTY_PANE_FILTERS }];
  // El terminal nuevo se lleva el foco: se acaba de abrir para elegirle una
  // fuente, y el árbol edita el enfocado.
  return { ...state, panes, view: { ...state.view, focus: panes.length } };
}

/** Cerrar un terminal renumera los que siguen — el `[3]` pasa a ser `[2]`.
 *  Es la misma promesa que hace la URL sufijada, y por eso el foco y el zoom
 *  se recalculan acá y no en el consumidor. */
export function removePane(state: LogsUrlState, paneId: number): LogsUrlState {
  if (state.panes.length <= 1) return state;
  const panes = state.panes.filter((_, index) => index !== paneId - 1);
  const shift = (id: number) => {
    if (id === 0) return 0;
    if (id === paneId) return 0;
    return id > paneId ? id - 1 : id;
  };
  return {
    ...state,
    panes,
    view: {
      ...state.view,
      focus: Math.min(Math.max(shift(state.view.focus) || 1, 1), panes.length),
      zoom: shift(state.view.zoom),
    },
  };
}

/** Presupuesto de requests paralelos del histórico **repartido entre los
 *  terminales**: con cuatro terminales a 12 targets cada uno serían hasta 48
 *  requests en paralelo por refresh. Nunca baja de 2 — con 1 el colapso a
 *  nivel service haría inútil cualquier selección mixta. */
export function targetBudget(paneCount: number): number {
  return Math.max(2, Math.floor(MAX_LOGS_QUERY_TARGETS / Math.max(1, paneCount)));
}
