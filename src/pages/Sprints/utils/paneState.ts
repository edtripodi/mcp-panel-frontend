import { parseViewMode } from "../../../components/ViewModeSwitch";
import type { ScopeType, SprintStatus } from "../../../api/types";
import { SPRINT_STATUS_VALUES } from "../../../api/labels";
import { VALID_SCOPE_TYPES } from "../../../api/types";
import {
  EMPTY_SPRINTS_FILTERS,
  type SprintsFiltersState,
  type SprintsView,
} from "../types/filters";
import {
  MAX_SPRINT_PANES,
  type PaneId,
  type PaneIdentity,
} from "../types/pane";
import {
  DEFAULT_SPRINTS_VIEW,
  SPRINTS_LAYOUT_MODES,
  type SprintsLayoutMode,
  type SprintsViewState,
} from "../types/view";
import { nextPaneId } from "./paneIdentity";

// URL ⇄ N panes de sprints. Identidad por ID (`a`, `b`, …), no por posición:
// `panes=a,b` fija el orden, y los params de cada pane van sufijados con `:`.
//
//   /sprints?panes=a,b&view:a=active&status:a=active&scope_type:a=service
//            &scope_id:a=boxit_v2&owner_team:a=fe_boxito&mine:a=1
//            &view:b=finalized&name:b=Cerrados&min=b&zoom=a&ui=grid
//
// El separador `:` no colisiona con el schema legacy (`view=`, `status=`,
// `scope_type=`, …) así que la URL vieja se detecta y se migra a pane `a`.

const STATUSES_RO = SPRINT_STATUS_VALUES as readonly string[];
const SCOPES_RO = VALID_SCOPE_TYPES as readonly string[];
const VIEWS_RO: readonly string[] = ["active", "finalized"];

/** Estado completo del multiplexor de sprints tal como viaja en la URL. */
export interface SprintsUrlState {
  /** Siempre al menos uno; a lo sumo `MAX_SPRINT_PANES`. Orden posicional. */
  panes: PaneIdentity[];
  view: SprintsViewState;
}

/** Params sufijados por pane. `name` va aparte porque es identidad, no
 *  filtro. `mine` es boolean, se serializa como `1`. */
const PANE_PARAMS = [
  "view", "status", "scope_type", "scope_id", "owner_team", "mine",
] as const;

const NAME_PARAM = "name";

function csv(raw: string): string[] {
  return raw.split(",").map((s) => s.trim()).filter(Boolean);
}

function readParam(sp: URLSearchParams, key: string, id: PaneId): string | null {
  return sp.get(`${key}:${id}`);
}

function filtersFromUrlFor(sp: URLSearchParams, id: PaneId): SprintsFiltersState {
  const rawView = readParam(sp, "view", id) ?? "";
  const rawStatus = readParam(sp, "status", id) ?? "";
  const rawScope = readParam(sp, "scope_type", id) ?? "";
  return {
    view: VIEWS_RO.includes(rawView) ? (rawView as SprintsView) : "active",
    status: STATUSES_RO.includes(rawStatus) ? (rawStatus as SprintStatus) : "",
    scopeType: SCOPES_RO.includes(rawScope) ? (rawScope as ScopeType) : "",
    scopeId: readParam(sp, "scope_id", id) ?? "",
    ownerTeamSlug: readParam(sp, "owner_team", id) ?? "",
    mineOnly: readParam(sp, "mine", id) === "1",
  };
}

function readPaneIds(sp: URLSearchParams): PaneId[] {
  const raw = sp.get("panes");
  if (raw == null) return [];
  const seen = new Set<PaneId>();
  const out: PaneId[] = [];
  for (const id of csv(raw)) {
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= MAX_SPRINT_PANES) break;
  }
  return out;
}

function readMinimizedSet(sp: URLSearchParams): Set<PaneId> {
  const raw = sp.get("min");
  if (raw == null) return new Set();
  return new Set(csv(raw));
}

function readName(sp: URLSearchParams, id: PaneId): string {
  return sp.get(`${NAME_PARAM}:${id}`) ?? "";
}

/** ¿URL legacy? (sin `panes=` y con algún param del schema viejo, sin sufijo
 *  de pane). */
function isLegacyUrl(sp: URLSearchParams): boolean {
  if (sp.has("panes")) return false;
  return PANE_PARAMS.some((k) => sp.has(k));
}

/** Migra una URL vieja a un único pane `a` con los mismos filtros. `mine=true`
 *  del schema viejo se traduce a `mine:a=1`. La URL se reescribe al schema
 *  nuevo apenas corre el próximo `writeState`. */
function migrateLegacy(sp: URLSearchParams): PaneIdentity {
  const rawView = sp.get("view") ?? "";
  const rawStatus = sp.get("status") ?? "";
  const rawScope = sp.get("scope_type") ?? "";
  return {
    id: "a",
    name: "",
    minimized: false,
    filters: {
      view: VIEWS_RO.includes(rawView) ? (rawView as SprintsView) : "active",
      status: STATUSES_RO.includes(rawStatus)
        ? (rawStatus as SprintStatus) : "",
      scopeType: SCOPES_RO.includes(rawScope) ? (rawScope as ScopeType) : "",
      scopeId: sp.get("scope_id") ?? "",
      ownerTeamSlug: sp.get("owner_team") ?? "",
      mineOnly: sp.get("mine") === "true",
    },
  };
}

export function sprintsStateFromUrl(sp: URLSearchParams): SprintsUrlState {
  const layout = parseViewMode<SprintsLayoutMode>(
    sp.get("ui"),
    DEFAULT_SPRINTS_VIEW.layout,
    SPRINTS_LAYOUT_MODES,
  );

  if (isLegacyUrl(sp)) {
    return {
      panes: [migrateLegacy(sp)],
      view: { ...DEFAULT_SPRINTS_VIEW, layout },
    };
  }

  const ids = readPaneIds(sp);
  const minimized = readMinimizedSet(sp);

  const panes: PaneIdentity[] =
    ids.length === 0
      ? [{
          id: "a",
          name: "",
          minimized: false,
          filters: { ...EMPTY_SPRINTS_FILTERS },
        }]
      : ids.map((id) => ({
          id,
          name: readName(sp, id),
          minimized: minimized.has(id),
          filters: filtersFromUrlFor(sp, id),
        }));

  const rawZoom = sp.get("zoom") ?? "";
  const zoom: PaneId | "" = panes.some((p) => p.id === rawZoom) ? rawZoom : "";

  return { panes, view: { layout, zoom } };
}

/** Único escritor de la URL del multiplexor. Toma las dos mitades juntas: si
 *  el view no entrara por parámetro, "Limpiar filtros" se llevaría puesto el
 *  layout. */
export function sprintsStateToUrl(state: SprintsUrlState): URLSearchParams {
  const sp = new URLSearchParams();
  const { panes, view } = state;

  sp.set("panes", panes.map((p) => p.id).join(","));

  panes.forEach((pane) => {
    const id = pane.id;
    const f = pane.filters;
    if (f.view !== "active") sp.set(`view:${id}`, f.view);
    if (f.status) sp.set(`status:${id}`, f.status);
    if (f.scopeType) sp.set(`scope_type:${id}`, f.scopeType);
    if (f.scopeId) sp.set(`scope_id:${id}`, f.scopeId);
    if (f.ownerTeamSlug) sp.set(`owner_team:${id}`, f.ownerTeamSlug);
    if (f.mineOnly) sp.set(`mine:${id}`, "1");
    if (pane.name) sp.set(`name:${id}`, pane.name);
  });

  const minIds = panes.filter((p) => p.minimized).map((p) => p.id);
  if (minIds.length > 0) sp.set("min", minIds.join(","));

  if (view.layout !== DEFAULT_SPRINTS_VIEW.layout) sp.set("ui", view.layout);
  if (view.zoom !== "") sp.set("zoom", view.zoom);
  return sp;
}

// ---- Operaciones sobre el conjunto de panes ------------------------------

export function patchPane(
  state: SprintsUrlState,
  id: PaneId,
  patch: Partial<SprintsFiltersState>,
): SprintsUrlState {
  const panes = state.panes.map((pane) =>
    pane.id === id ? { ...pane, filters: { ...pane.filters, ...patch } } : pane,
  );
  return { ...state, panes };
}

/** Un pane nuevo hereda el encuadre del que lo abrió (view + scope) y arranca
 *  sin filtros de status ni owner. Lo único que cambia entre dos panes del
 *  mismo scope es qué status miran, así no obliga a re-elegir el proyecto. */
export function addPane(
  state: SprintsUrlState,
  fromId?: PaneId,
): SprintsUrlState {
  if (state.panes.length >= MAX_SPRINT_PANES) return state;
  const src =
    (fromId ? state.panes.find((p) => p.id === fromId) : undefined) ??
    state.panes[0];
  const id = nextPaneId(state.panes.map((p) => p.id));
  const panes = [
    ...state.panes,
    {
      id,
      name: "",
      minimized: false,
      filters: {
        ...EMPTY_SPRINTS_FILTERS,
        view: src.filters.view,
        scopeType: src.filters.scopeType,
        scopeId: src.filters.scopeId,
      },
    },
  ];
  return { ...state, panes };
}

export function movePane(
  state: SprintsUrlState,
  from: PaneId,
  to: PaneId,
): SprintsUrlState {
  if (from === to) return state;
  const fromIdx = state.panes.findIndex((p) => p.id === from);
  const toIdx = state.panes.findIndex((p) => p.id === to);
  if (fromIdx === -1 || toIdx === -1) return state;
  const panes = [...state.panes];
  const [moved] = panes.splice(fromIdx, 1);
  panes.splice(toIdx, 0, moved);
  return { ...state, panes };
}

export function removePane(
  state: SprintsUrlState,
  id: PaneId,
): SprintsUrlState {
  if (state.panes.length <= 1) return state;
  const panes = state.panes.filter((p) => p.id !== id);
  const zoom = state.view.zoom === id ? "" : state.view.zoom;
  return { ...state, panes, view: { ...state.view, zoom } };
}

export function renamePane(
  state: SprintsUrlState,
  id: PaneId,
  name: string,
): SprintsUrlState {
  const trimmed = name.trim().slice(0, 120);
  const panes = state.panes.map((pane) =>
    pane.id === id ? { ...pane, name: trimmed } : pane,
  );
  return { ...state, panes };
}

/** Set/unset del flag `minimized` de un pane. Mutuamente excluyente con el
 *  zoom: si se minimiza el pane zoomed, sale del zoom. */
export function setMinimized(
  state: SprintsUrlState,
  id: PaneId,
  minimized: boolean,
): SprintsUrlState {
  const panes = state.panes.map((pane) =>
    pane.id === id ? { ...pane, minimized } : pane,
  );
  const zoom = minimized && state.view.zoom === id ? "" : state.view.zoom;
  return { ...state, panes, view: { ...state.view, zoom } };
}
