import { Button } from "@heroui/button";
import { Select, SelectItem } from "@heroui/select";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown,
} from "lucide-react";
import {
  memo, useCallback, useEffect, useMemo, useRef, useState,
} from "react";
import {
  scopeTypeLabel, SPRINT_STATUS_LABELS, sprintStatusLabel,
} from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type { SprintLite, SprintStatus, Team } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import {
  SPRINTS_VIEW_STATUSES,
  type SprintsFiltersState, type SprintsView,
} from "../types/filters";
import {
  autoGranularity, buildGanttRange, buildMonthBand, buildTicks,
  type GanttGranularity, type GanttRange,
  isoToLeftPx, nowLeftPx, rangeWidthPx,
} from "../utils/ganttScale";
import { filtersToServerParams } from "../utils/serializeFilters";

const LEFT_COL_WIDTH = 300;
const ROW_HEIGHT = 36;
const GROUP_HEADER_HEIGHT = 30;
const HEADER_MONTH_HEIGHT = 22;
const HEADER_TICK_HEIGHT = 26;
const HEADER_TOTAL_HEIGHT = HEADER_MONTH_HEIGHT + HEADER_TICK_HEIGHT;
const INDENT_PX = 16;
const TREE_BASE_PAD = 8;

const STATUS_DOT_COLOR: Record<string, string> = {
  active: "bg-success",
  draft: "bg-primary",
  closed: "bg-default-400",
  cancelled: "bg-warning",
};

const BAR_BG: Record<string, string> = {
  active: "bg-success-500/85 border-success-600 text-white",
  draft: "bg-primary-500/75 border-primary-600 text-white",
  closed: "bg-default-400/70 border-default-500 text-white",
  cancelled: "bg-warning-500/80 border-warning-600 text-white",
};

function dotClass(status: string): string {
  return STATUS_DOT_COLOR[status] ?? STATUS_DOT_COLOR.closed;
}
function barClass(status: string): string {
  return BAR_BG[status] ?? BAR_BG.closed;
}

// ---- Agrupación configurable (selector de 2 niveles) ----------------
//
// El Gantt agrupa los root sprints por hasta 2 niveles elegibles. Los
// sub-sprints (parent_sprint_id) siguen colgando recursivamente de su root,
// sin importar el criterio de agrupación.

type GroupDim = "team" | "owner" | "scope_type" | "slug";
type GroupLevel = GroupDim | "none";

const GROUP_LEVEL_OPTIONS: GroupLevel[] = [
  "team", "owner", "scope_type", "slug", "none",
];
const GROUP_DIM_LABELS: Record<GroupLevel, string> = {
  team: "Equipo",
  owner: "Owner",
  scope_type: "Tipo de scope",
  slug: "Slug",
  none: "Ninguno",
};

type Grouping = [GroupLevel, GroupLevel];
const DEFAULT_GROUPING: Grouping = ["team", "slug"];

const COLLAPSED_GROUPS_STORAGE_KEY = "mcp-panel:sprints-gantt-collapsed-groups";
const GROUPING_STORAGE_KEY = "mcp-panel:sprints-gantt-grouping";
// Separador para keys compuestas. El pipe no aparece en slugs, scope_id ni
// dev_ids, así que no colisiona con valores reales.
const KEY_SEP = "|";

function isGroupLevel(v: unknown): v is GroupLevel {
  return v === "none" || v === "team" || v === "owner"
    || v === "scope_type" || v === "slug";
}

function loadGrouping(): Grouping {
  try {
    const raw = localStorage.getItem(GROUPING_STORAGE_KEY);
    if (!raw) return DEFAULT_GROUPING;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length !== 2) return DEFAULT_GROUPING;
    const [a, b] = parsed;
    if (!isGroupLevel(a) || !isGroupLevel(b)) return DEFAULT_GROUPING;
    return [a, b];
  } catch {
    return DEFAULT_GROUPING;
  }
}

function persistGrouping(g: Grouping): void {
  try {
    localStorage.setItem(GROUPING_STORAGE_KEY, JSON.stringify(g));
  } catch {
    // localStorage puede fallar por quota o estar deshabilitado — no romper UI.
  }
}

function loadStringSet(storageKey: string): Set<string> {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((s): s is string => typeof s === "string"));
  } catch {
    return new Set();
  }
}

function persistStringSet(storageKey: string, set: Set<string>): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify([...set]));
  } catch {
    // localStorage puede fallar por quota o estar deshabilitado — no romper UI.
  }
}

function scopeGroupLabel(scopeType: string, scopeId: string): string {
  const typeLabel = scopeTypeLabel(scopeType);
  return scopeId ? `${typeLabel} · ${scopeId}` : typeLabel;
}

function groupHeaderBg(level: number): string {
  if (level <= 0) return "bg-default-100/70 hover:bg-default-200/70";
  if (level === 1) return "bg-default-50 hover:bg-default-100/80";
  return "bg-default-50/60 hover:bg-default-100/60";
}
function groupBandBg(level: number): string {
  if (level <= 0) return "bg-default-100/70";
  if (level === 1) return "bg-default-50";
  return "bg-default-50/60";
}

interface SprintRow {
  kind: "sprint";
  sprint: SprintLite;
  depth: number;
  hasChildren: boolean;
  isExpanded: boolean;
  topPx: number;
  heightPx: number;
}
interface GroupHeaderRow {
  kind: "group_header";
  level: number;
  dim: GroupDim;
  collapseKey: string;
  label: string;
  count: number;
  spanStartIso: string | null;
  spanEndIso: string | null;
  isCollapsed: boolean;
  // Sub-grupos y sprints-con-hijos que cuelgan de este grupo (excluye el
  // propio). Alimentan el botón "expandir/contraer todo" del accordion padre.
  descendantCollapseKeys: string[];
  descendantExpandableIds: number[];
  subtreeFullyExpanded: boolean;
  topPx: number;
  heightPx: number;
}
type GanttRow = SprintRow | GroupHeaderRow;

export interface SprintsGanttProps {
  filters: SprintsFiltersState;
  onPatchFilters: (patch: Partial<SprintsFiltersState>) => void;
  onSelectSprint: (sprintId: number) => void;
}

export function SprintsGantt({
  filters, onPatchFilters, onSelectSprint,
}: SprintsGanttProps) {
  const [granularity, setGranularity] =
    useState<GanttGranularity | "auto">("auto");
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [grouping, setGrouping] = useState<Grouping>(loadGrouping);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(
    () => loadStringSet(COLLAPSED_GROUPS_STORAGE_KEY),
  );

  const handleToggleExpand = useCallback((sprintId: number) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(sprintId)) next.delete(sprintId);
      else next.add(sprintId);
      return next;
    });
  }, []);

  const handleToggleGroup = useCallback((collapseKey: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(collapseKey)) next.delete(collapseKey);
      else next.add(collapseKey);
      persistStringSet(COLLAPSED_GROUPS_STORAGE_KEY, next);
      return next;
    });
  }, []);

  const handleChangeGrouping = useCallback((idx: 0 | 1, value: GroupLevel) => {
    setGrouping((prev) => {
      const next: Grouping = idx === 0 ? [value, prev[1]] : [prev[0], value];
      persistGrouping(next);
      return next;
    });
  }, []);

  const mineOnly = filters.mineOnly;
  const params = filtersToServerParams(filters);

  const { data, isLoading, error } = useQuery({
    queryKey: ["getListarSprints", mineOnly, params],
    queryFn: async () => {
      if (mineOnly) {
        return (
          await mcp.get<SprintLite[]>("/api/management/sprints/mine")
        ).data;
      }
      return (
        await mcp.get<SprintLite[]>("/api/management/sprints", { params })
      ).data;
    },
    staleTime: 60_000,
  });

  // Catálogo de teams para mostrar el name (no solo el slug) en los headers.
  const { data: teamsData } = useQuery({
    queryKey: ["getListarTeamsPicker"],
    queryFn: async () => (
      await mcp.get<Team[]>("/api/management/teams")
    ).data,
    staleTime: 60_000,
  });
  const teamNameBySlug = useMemo(() => {
    const m = new Map<string, string>();
    for (const t of (teamsData ?? []).filter(Boolean)) {
      m.set(t.slug, t.name);
    }
    return m;
  }, [teamsData]);

  const sprints: SprintLite[] = useMemo(() => {
    const raw = (data ?? []).filter(Boolean);
    let arr = !mineOnly ? raw : raw.filter((s) => {
      if (filters.status && s.status !== filters.status) return false;
      if (filters.scopeType && s.scope_type !== filters.scopeType) return false;
      if (filters.scopeId && s.scope_id !== filters.scopeId) return false;
      if (filters.ownerTeamSlug
          && s.owner_team_role_slug !== filters.ownerTeamSlug) return false;
      return true;
    });
    // Filtro client-side autorizado: el endpoint acepta un único `status`,
    // y la vista parte el dataset en {draft,active} vs {closed,cancelled}.
    const allowed = new Set<string>(SPRINTS_VIEW_STATUSES[filters.view]);
    arr = arr.filter((s) => allowed.has(s.status));
    return [...arr].sort((a, b) => {
      const sa = new Date(a.starts_at).getTime();
      const sb = new Date(b.starts_at).getTime();
      if (Number.isFinite(sa) && Number.isFinite(sb) && sa !== sb) {
        return sa - sb;
      }
      return a.id - b.id;
    });
  }, [data, mineOnly, filters]);

  const resolvedGranularity: GanttGranularity = useMemo(() => {
    if (granularity !== "auto") return granularity;
    if (sprints.length === 0) return "week";
    let minStart = Infinity;
    let maxEnd = -Infinity;
    for (const s of sprints) {
      const a = new Date(s.starts_at).getTime();
      const b = new Date(s.ends_at).getTime();
      if (Number.isFinite(a) && a < minStart) minStart = a;
      if (Number.isFinite(b) && b > maxEnd) maxEnd = b;
    }
    if (!Number.isFinite(minStart) || !Number.isFinite(maxEnd)) return "week";
    const span = Math.max((maxEnd - minStart) / (24 * 60 * 60 * 1000), 1);
    return autoGranularity(span);
  }, [granularity, sprints]);

  const range = useMemo(
    () => buildGanttRange(sprints, resolvedGranularity),
    [sprints, resolvedGranularity],
  );
  const monthBand = useMemo(() => buildMonthBand(range), [range]);
  const ticks = useMemo(() => buildTicks(range), [range]);
  const todayLeft = useMemo(() => nowLeftPx(range), [range]);
  const todayVisible = todayLeft >= 0 && todayLeft <= range.totalWidthPx;

  // Construcción del árbol: agrupamos los root sprints por los niveles activos
  // y colgamos los hijos debajo del padre (si está expandido). Children con
  // parent_sprint_id que apunta fuera del dataset visible se promueven a root
  // para no perderlos. Cada header acumula sus descendientes (sub-grupos +
  // sprints con hijos) para el botón "expandir/contraer todo" del accordion.
  const rows: GanttRow[] = useMemo(() => {
    const activeLevels: GroupDim[] = [];
    for (const lv of grouping) {
      if (lv !== "none" && !activeLevels.includes(lv)) activeLevels.push(lv);
    }

    const byId = new Map<number, SprintLite>();
    for (const s of sprints) byId.set(s.id, s);

    const childrenByParent = new Map<number, SprintLite[]>();
    const rootSprints: SprintLite[] = [];
    for (const s of sprints) {
      if (s.parent_sprint_id != null && byId.has(s.parent_sprint_id)) {
        const list = childrenByParent.get(s.parent_sprint_id) ?? [];
        list.push(s);
        childrenByParent.set(s.parent_sprint_id, list);
      } else {
        rootSprints.push(s);
      }
    }

    const sortByStart = (a: SprintLite, b: SprintLite) => {
      const ta = new Date(a.starts_at).getTime();
      const tb = new Date(b.starts_at).getTime();
      if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) {
        return ta - tb;
      }
      return a.id - b.id;
    };

    const dimKeyOf = (dim: GroupDim, s: SprintLite): string => {
      switch (dim) {
        case "team": return s.owner_team_role_slug || "";
        case "owner": return String(s.owner_dev_id);
        case "scope_type": return s.scope_type || "";
        case "slug": return `${s.scope_type}${KEY_SEP}${s.scope_id ?? ""}`;
      }
    };
    const dimLabelOf = (dim: GroupDim, s: SprintLite): string => {
      switch (dim) {
        case "team":
          return teamNameBySlug.get(s.owner_team_role_slug)
            ?? (s.owner_team_role_slug || "Sin equipo asignado");
        case "owner":
          return s.owner?.name ?? "Owner sin nombre";
        case "scope_type":
          return scopeTypeLabel(s.scope_type) || "Sin tipo de scope";
        case "slug":
          return scopeGroupLabel(s.scope_type, s.scope_id ?? "");
      }
    };

    // Rango temporal agregado del grupo (incluye sub-sprints anidados) para
    // dibujar la barra-resumen cuando el grupo está colapsado.
    const spanOf = (
      groupRoots: SprintLite[],
    ): { startIso: string; endIso: string } | null => {
      let minMs = Infinity;
      let maxMs = -Infinity;
      let startIso: string | null = null;
      let endIso: string | null = null;
      const visit = (s: SprintLite) => {
        const a = new Date(s.starts_at).getTime();
        const b = new Date(s.ends_at).getTime();
        if (Number.isFinite(a) && a < minMs) { minMs = a; startIso = s.starts_at; }
        if (Number.isFinite(b) && b > maxMs) { maxMs = b; endIso = s.ends_at; }
        for (const c of childrenByParent.get(s.id) ?? []) visit(c);
      };
      for (const r of groupRoots) visit(r);
      if (startIso == null || endIso == null) return null;
      return { startIso, endIso };
    };

    const acc: GanttRow[] = [];
    let y = 0;

    // Sprints con hijos dentro del subtree de `roots` (para expandir/contraer
    // todo el accordion). Recorre roots + descendientes.
    const expandableInSubtree = (roots: SprintLite[]): number[] => {
      const ids: number[] = [];
      const visit = (s: SprintLite) => {
        const ch = childrenByParent.get(s.id) ?? [];
        if (ch.length > 0) ids.push(s.id);
        for (const c of ch) visit(c);
      };
      for (const r of roots) visit(r);
      return ids;
    };

    const pushSprintRecursive = (s: SprintLite, depth: number) => {
      const children = childrenByParent.get(s.id) ?? [];
      const hasChildren = children.length > 0;
      const isExpanded = hasChildren && expanded.has(s.id);
      acc.push({
        kind: "sprint",
        sprint: s,
        depth,
        hasChildren,
        isExpanded,
        topPx: y,
        heightPx: ROW_HEIGHT,
      });
      y += ROW_HEIGHT;
      if (isExpanded) {
        for (const c of [...children].sort(sortByStart)) {
          pushSprintRecursive(c, depth + 1);
        }
      }
    };

    // Recorre el árbol de grupos. `visible` indica si la fila debe emitirse
    // (todos los ancestros expandidos); siempre se recorre para acumular los
    // descendientes, aunque algún ancestro esté colapsado. Devuelve las
    // collapseKeys de sub-grupos y los ids de sprints-con-hijos del subtree.
    const buildLevel = (
      subset: SprintLite[],
      levelIdx: number,
      parentKey: string,
      groupDepth: number,
      visible: boolean,
    ): { descKeys: string[]; descParentIds: number[] } => {
      if (levelIdx >= activeLevels.length) {
        if (visible) {
          for (const r of subset.slice().sort(sortByStart)) {
            pushSprintRecursive(r, groupDepth);
          }
        }
        return { descKeys: [], descParentIds: expandableInSubtree(subset) };
      }
      const dim = activeLevels[levelIdx];
      const byKey = new Map<string, SprintLite[]>();
      for (const r of subset) {
        const k = dimKeyOf(dim, r);
        const list = byKey.get(k) ?? [];
        list.push(r);
        byKey.set(k, list);
      }
      const sortedKeys = [...byKey.keys()].sort((a, b) => {
        const la = dimLabelOf(dim, byKey.get(a)![0]);
        const lb = dimLabelOf(dim, byKey.get(b)![0]);
        return la.localeCompare(lb, "es");
      });
      const aggKeys: string[] = [];
      const aggParentIds: number[] = [];
      for (const k of sortedKeys) {
        const groupSprints = byKey.get(k)!;
        const collapseKey = `${parentKey}${KEY_SEP}${dim}=${k}`;
        const isCollapsed = collapsedGroups.has(collapseKey);
        let headerRow: GroupHeaderRow | null = null;
        if (visible) {
          const span = spanOf(groupSprints);
          headerRow = {
            kind: "group_header",
            level: groupDepth,
            dim,
            collapseKey,
            label: dimLabelOf(dim, groupSprints[0]),
            count: groupSprints.length,
            spanStartIso: span?.startIso ?? null,
            spanEndIso: span?.endIso ?? null,
            isCollapsed,
            descendantCollapseKeys: [],
            descendantExpandableIds: [],
            subtreeFullyExpanded: true,
            topPx: y,
            heightPx: GROUP_HEADER_HEIGHT,
          };
          acc.push(headerRow);
          y += GROUP_HEADER_HEIGHT;
        }
        const child = buildLevel(
          groupSprints, levelIdx + 1, collapseKey, groupDepth + 1,
          visible && !isCollapsed,
        );
        if (headerRow) {
          headerRow.descendantCollapseKeys = child.descKeys;
          headerRow.descendantExpandableIds = child.descParentIds;
          headerRow.subtreeFullyExpanded =
            child.descKeys.every((kk) => !collapsedGroups.has(kk))
            && child.descParentIds.every((id) => expanded.has(id));
        }
        aggKeys.push(collapseKey, ...child.descKeys);
        aggParentIds.push(...child.descParentIds);
      }
      return { descKeys: aggKeys, descParentIds: aggParentIds };
    };

    buildLevel(rootSprints, 0, "", 0, true);

    return acc;
  }, [sprints, expanded, collapsedGroups, teamNameBySlug, grouping]);

  const handleToggleSubtree = useCallback((row: GroupHeaderRow) => {
    const expand = !row.subtreeFullyExpanded;
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      for (const k of row.descendantCollapseKeys) {
        if (expand) next.delete(k);
        else next.add(k);
      }
      persistStringSet(COLLAPSED_GROUPS_STORAGE_KEY, next);
      return next;
    });
    setExpanded((prev) => {
      const next = new Set(prev);
      for (const id of row.descendantExpandableIds) {
        if (expand) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }, []);

  // Sync vertical scroll entre los dos paneles (izq fijo / der timeline).
  const leftScrollRef = useRef<HTMLDivElement>(null);
  const rightScrollRef = useRef<HTMLDivElement>(null);
  const syncingRef = useRef(false);

  const handleLeftScroll = useCallback(() => {
    if (syncingRef.current) return;
    const l = leftScrollRef.current;
    const r = rightScrollRef.current;
    if (!l || !r) return;
    if (r.scrollTop === l.scrollTop) return;
    syncingRef.current = true;
    r.scrollTop = l.scrollTop;
    requestAnimationFrame(() => { syncingRef.current = false; });
  }, []);

  const handleRightScroll = useCallback(() => {
    if (syncingRef.current) return;
    const l = leftScrollRef.current;
    const r = rightScrollRef.current;
    if (!l || !r) return;
    if (l.scrollTop === r.scrollTop) return;
    syncingRef.current = true;
    l.scrollTop = r.scrollTop;
    requestAnimationFrame(() => { syncingRef.current = false; });
  }, []);

  // Al montar / cambiar de escala, posicionar el scroll horizontal para
  // que "hoy" quede pegado a la izquierda (con 1 día de padding visible).
  useEffect(() => {
    const r = rightScrollRef.current;
    if (!r) return;
    const target = Math.max(todayLeft - range.pxPerDay, 0);
    r.scrollLeft = target;
  }, [range.startMs, range.pxPerDay, todayLeft]);

  if (isLoading) return <Spinner size="sm" label="Cargando sprints…" />;
  if (error) return <ApiErrorMessage error={error} />;
  if (sprints.length === 0) {
    return (
      <p className="text-default-500 text-sm">
        No hay sprints para estos filtros.
      </p>
    );
  }

  const totalRowsHeight = rows.length === 0
    ? 0
    : rows[rows.length - 1].topPx + rows[rows.length - 1].heightPx;
  const sprintCount = sprints.length;

  return (
    <div className="flex flex-col h-full border border-divider rounded-md bg-content1 overflow-hidden">
      <Toolbar
        count={sprintCount}
        granularity={granularity}
        resolved={resolvedGranularity}
        onGranularity={setGranularity}
        grouping={grouping}
        onChangeGrouping={handleChangeGrouping}
      />

      <div className="flex flex-1 min-h-0">
        {/* Panel izquierdo fijo */}
        <div
          className="flex flex-col flex-shrink-0 border-r border-divider bg-content1"
          style={{ width: LEFT_COL_WIDTH }}
        >
          <div
            className="flex-shrink-0 border-b border-divider px-3 flex items-center justify-between gap-2"
            style={{ height: HEADER_TOTAL_HEIGHT }}
          >
            <span className="text-xs uppercase tracking-wide text-default-500 font-semibold">
              Sprint
            </span>
            <ViewStatusSegment
              view={filters.view}
              value={filters.status}
              onChange={(s) => onPatchFilters({ status: s })}
            />
          </div>
          <div
            ref={leftScrollRef}
            onScroll={handleLeftScroll}
            className="flex-1 overflow-y-auto overflow-x-hidden [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
          >
            {rows.map((row) => {
              if (row.kind === "group_header") {
                return (
                  <GroupHeaderLeftCell
                    key={`grp-${row.collapseKey}`}
                    row={row}
                    onToggle={handleToggleGroup}
                    onToggleSubtree={handleToggleSubtree}
                  />
                );
              }
              return (
                <SprintLeftCell
                  key={`sprint-${row.sprint.id}`}
                  row={row}
                  onSelect={onSelectSprint}
                  onToggleExpand={handleToggleExpand}
                />
              );
            })}
          </div>
        </div>

        {/* Panel derecho con timeline scrollable */}
        <div
          ref={rightScrollRef}
          onScroll={handleRightScroll}
          className="flex-1 overflow-auto relative"
        >
          <div
            className="relative"
            style={{ width: range.totalWidthPx }}
          >
            {/* Header sticky-top */}
            <div
              className="sticky top-0 z-20 bg-content1 border-b border-divider"
              style={{ height: HEADER_TOTAL_HEIGHT }}
            >
              <div
                className="absolute top-0 left-0 right-0 flex"
                style={{ height: HEADER_MONTH_HEIGHT }}
              >
                {monthBand.map((m) => (
                  <div
                    key={m.key}
                    className="border-r border-divider/60 flex items-center px-2 text-[11px] font-semibold text-default-600 uppercase tracking-wide overflow-hidden"
                    style={{ width: m.widthPx }}
                    title={m.label}
                  >
                    <span className="truncate">{m.label}</span>
                  </div>
                ))}
              </div>
              <div
                className="absolute left-0 right-0 flex border-t border-divider/60"
                style={{ top: HEADER_MONTH_HEIGHT, height: HEADER_TICK_HEIGHT }}
              >
                {ticks.map((t) => (
                  <div
                    key={t.key}
                    className={
                      "border-r border-divider/40 flex items-center justify-center text-[10px] " +
                      (t.isToday
                        ? "bg-primary/10 text-primary-700 font-semibold"
                        : "text-default-500")
                    }
                    style={{ width: t.widthPx }}
                  >
                    <span className="truncate px-0.5">{t.label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Cuerpo del timeline */}
            <div className="relative" style={{ height: totalRowsHeight }}>
              {/* Grid columnas */}
              <div className="absolute inset-0 flex pointer-events-none">
                {ticks.map((t) => (
                  <div
                    key={t.key}
                    className={
                      "border-r border-divider/30 " +
                      (t.isToday ? "bg-primary/5" : "")
                    }
                    style={{ width: t.widthPx }}
                  />
                ))}
              </div>

              {todayVisible && (
                <div
                  className="absolute top-0 bottom-0 w-px bg-primary z-10 pointer-events-none"
                  style={{ left: todayLeft }}
                />
              )}

              {rows.map((row) => {
                if (row.kind === "group_header") {
                  return (
                    <GroupHeaderRightBand
                      key={`grp-band-${row.collapseKey}`}
                      row={row}
                      range={range}
                    />
                  );
                }
                return (
                  <SprintBarRow
                    key={`bar-${row.sprint.id}`}
                    row={row}
                    range={range}
                    onSelect={onSelectSprint}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface ToolbarProps {
  count: number;
  granularity: GanttGranularity | "auto";
  resolved: GanttGranularity;
  onGranularity: (g: GanttGranularity | "auto") => void;
  grouping: Grouping;
  onChangeGrouping: (idx: 0 | 1, value: GroupLevel) => void;
}

function Toolbar({
  count, granularity, resolved, onGranularity,
  grouping, onChangeGrouping,
}: ToolbarProps) {
  const opts: Array<{ key: GanttGranularity | "auto"; label: string }> = [
    { key: "auto", label: "Auto" },
    { key: "day", label: "Día" },
    { key: "week", label: "Semana" },
    { key: "month", label: "Mes" },
  ];
  const resolvedLabel =
    resolved === "day" ? "Día" : resolved === "week" ? "Semana" : "Mes";
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2 border-b border-divider bg-content1 flex-shrink-0 flex-wrap">
      <div className="flex items-center gap-2 flex-wrap">
        <p className="text-xs text-default-500">
          {count} sprint{count === 1 ? "" : "s"}
          {granularity === "auto" && (
            <span className="ml-1 text-default-400">
              · escala {resolvedLabel.toLowerCase()}
            </span>
          )}
        </p>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-default-500 hidden md:inline">
            Agrupar
          </span>
          <Select
            size="sm"
            variant="bordered"
            fullWidth={false}
            aria-label="Primer nivel de agrupación"
            selectedKeys={new Set([grouping[0]])}
            onSelectionChange={(keys) => {
              const k = Array.from(keys)[0];
              if (isGroupLevel(k)) onChangeGrouping(0, k);
            }}
          >
            {GROUP_LEVEL_OPTIONS.map((o) => (
              <SelectItem key={o} textValue={GROUP_DIM_LABELS[o]}>
                {GROUP_DIM_LABELS[o]}
              </SelectItem>
            ))}
          </Select>
          <span className="text-default-400 text-xs">›</span>
          <Select
            size="sm"
            variant="bordered"
            fullWidth={false}
            aria-label="Segundo nivel de agrupación"
            selectedKeys={new Set([grouping[1]])}
            onSelectionChange={(keys) => {
              const k = Array.from(keys)[0];
              if (isGroupLevel(k)) onChangeGrouping(1, k);
            }}
          >
            {GROUP_LEVEL_OPTIONS.map((o) => (
              <SelectItem key={o} textValue={GROUP_DIM_LABELS[o]}>
                {GROUP_DIM_LABELS[o]}
              </SelectItem>
            ))}
          </Select>
        </div>
      </div>
      <div className="flex items-center gap-1">
        {opts.map((o) => {
          const isActive = granularity === o.key;
          return (
            <Button
              key={o.key}
              size="sm"
              variant={isActive ? "flat" : "light"}
              color={isActive ? "primary" : "default"}
              onPress={() => onGranularity(o.key)}
            >
              {o.label}
            </Button>
          );
        })}
      </div>
    </div>
  );
}

interface GroupHeaderLeftCellProps {
  row: GroupHeaderRow;
  onToggle: (collapseKey: string) => void;
  onToggleSubtree: (row: GroupHeaderRow) => void;
}

const GroupHeaderLeftCell = memo(function GroupHeaderLeftCell({
  row, onToggle, onToggleSubtree,
}: GroupHeaderLeftCellProps) {
  const indentPx = TREE_BASE_PAD + row.level * INDENT_PX;
  const isTop = row.level === 0;
  // El botón de expandir/contraer-todo vive en el accordion padre principal
  // (nivel 0). Solo tiene sentido si el grupo está abierto y tiene algo dentro
  // que togglear (sub-grupos o sprints con hijos).
  const hasSubtree =
    row.descendantCollapseKeys.length > 0
    || row.descendantExpandableIds.length > 0;
  const showSubtreeBtn = isTop && !row.isCollapsed && hasSubtree;
  return (
    <div
      className={
        "w-full border-b border-divider/50 flex items-center " +
        groupHeaderBg(row.level)
      }
      style={{ height: row.heightPx, paddingLeft: indentPx, paddingRight: 4 }}
    >
      <button
        type="button"
        onClick={() => onToggle(row.collapseKey)}
        aria-expanded={!row.isCollapsed}
        aria-label={
          row.isCollapsed
            ? `Expandir grupo ${row.label}`
            : `Contraer grupo ${row.label}`
        }
        className="flex items-center gap-1.5 min-w-0 flex-1 h-full text-left"
        title={`${GROUP_DIM_LABELS[row.dim]}: ${row.label}`}
      >
        <span className="w-4 h-4 flex items-center justify-center text-default-500 flex-shrink-0">
          {row.isCollapsed
            ? <ChevronRight size={14} />
            : <ChevronDown size={14} />}
        </span>
        <span
          className={
            "truncate " + (isTop
              ? "text-xs font-semibold uppercase tracking-wide text-default-600"
              : "text-[11px] font-medium text-default-600")
          }
        >
          {row.label}
        </span>
        <span className="text-[10px] text-default-400 flex-shrink-0">
          ({row.count})
        </span>
      </button>
      {showSubtreeBtn && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSubtree(row);
          }}
          aria-label={
            row.subtreeFullyExpanded
              ? `Contraer todo dentro de ${row.label}`
              : `Expandir todo dentro de ${row.label}`
          }
          title={
            row.subtreeFullyExpanded
              ? "Contraer todo el grupo"
              : "Expandir todo el grupo"
          }
          className="w-6 h-6 flex items-center justify-center rounded text-default-500 hover:text-foreground hover:bg-default-200/70 flex-shrink-0"
        >
          {row.subtreeFullyExpanded
            ? <ChevronsDownUp size={14} />
            : <ChevronsUpDown size={14} />}
        </button>
      )}
    </div>
  );
});

interface GroupHeaderRightBandProps {
  row: GroupHeaderRow;
  range: GanttRange;
}

const GroupHeaderRightBand = memo(function GroupHeaderRightBand({
  row, range,
}: GroupHeaderRightBandProps) {
  const showSummary =
    row.isCollapsed && row.spanStartIso != null && row.spanEndIso != null;
  return (
    <div
      className={
        "absolute left-0 right-0 border-b border-divider/50 pointer-events-none " +
        groupBandBg(row.level)
      }
      style={{ top: row.topPx, height: row.heightPx }}
    >
      {showSummary && (
        <div
          className="absolute rounded-sm bg-default-400/40 border border-default-400/60 pointer-events-auto"
          style={{
            left: isoToLeftPx(row.spanStartIso!, range),
            width: rangeWidthPx(row.spanStartIso!, row.spanEndIso!, range),
            top: 8,
            height: row.heightPx - 16,
          }}
          title={
            `${row.label} · ${row.count} sprint${row.count === 1 ? "" : "s"}\n` +
            `${formatDateTime(row.spanStartIso!)} → ${formatDateTime(row.spanEndIso!)}`
          }
        />
      )}
    </div>
  );
});

interface SprintLeftCellProps {
  row: SprintRow;
  onSelect: (id: number) => void;
  onToggleExpand: (id: number) => void;
}

const SprintLeftCell = memo(function SprintLeftCell({
  row, onSelect, onToggleExpand,
}: SprintLeftCellProps) {
  const { sprint, depth, hasChildren, isExpanded } = row;
  const indentPx = TREE_BASE_PAD + depth * INDENT_PX;
  return (
    <div
      className="w-full border-b border-divider/40 hover:bg-default-100 flex items-center"
      style={{ height: row.heightPx, paddingLeft: indentPx, paddingRight: 8 }}
      title={`${sprintStatusLabel(sprint.status)} · ${sprint.title}`}
    >
      {hasChildren
        ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleExpand(sprint.id);
            }}
            aria-label={isExpanded ? "Contraer sub-sprints" : "Expandir sub-sprints"}
            aria-expanded={isExpanded}
            className="w-5 h-5 flex items-center justify-center rounded text-default-500 hover:text-foreground hover:bg-default-200 flex-shrink-0"
          >
            {isExpanded
              ? <ChevronDown size={14} />
              : <ChevronRight size={14} />}
          </button>
        )
        : <span className="w-5 h-5 flex-shrink-0" aria-hidden />}
      <span
        className={`inline-block w-2 h-2 rounded-full flex-shrink-0 ml-1 ${dotClass(sprint.status)}`}
        aria-label={sprintStatusLabel(sprint.status)}
      />
      <button
        type="button"
        onClick={() => onSelect(sprint.id)}
        className="flex flex-col min-w-0 flex-1 ml-2 text-left"
      >
        <span className="text-xs font-medium text-foreground truncate">
          {sprint.title}
        </span>
        <span className="text-[10px] text-default-500 truncate">
          {scopeTypeLabel(sprint.scope_type)} · {sprint.owner_team_role_slug}
        </span>
      </button>
    </div>
  );
});

interface SprintBarRowProps {
  row: SprintRow;
  range: GanttRange;
  onSelect: (id: number) => void;
}

const SprintBarRow = memo(function SprintBarRow({
  row, range, onSelect,
}: SprintBarRowProps) {
  const { sprint, topPx, heightPx } = row;
  const leftPx = isoToLeftPx(sprint.starts_at, range);
  const widthPx = rangeWidthPx(sprint.starts_at, sprint.ends_at, range);
  const tooltipText =
    `${sprint.title}\n` +
    `Inicio: ${formatDateTime(sprint.starts_at)}\n` +
    `Fin: ${formatDateTime(sprint.ends_at)}\n` +
    `${scopeTypeLabel(sprint.scope_type)}: ${sprint.scope_id}\n` +
    `#${sprint.id} · ${sprint.slug}`;
  return (
    <div
      className="absolute left-0 right-0 border-b border-divider/40"
      style={{ top: topPx, height: heightPx }}
    >
      <button
        type="button"
        onClick={() => onSelect(sprint.id)}
        title={tooltipText}
        aria-label={tooltipText}
        className={
          "absolute rounded-md border shadow-sm hover:brightness-110 " +
          barClass(sprint.status)
        }
        style={{
          left: leftPx,
          width: widthPx,
          top: 6,
          height: heightPx - 12,
        }}
      />
    </div>
  );
});

interface ViewStatusSegmentProps {
  view: SprintsView;
  value: SprintStatus | "";
  onChange: (next: SprintStatus | "") => void;
}

function ViewStatusSegment({
  view, value, onChange,
}: ViewStatusSegmentProps) {
  const opts = useMemo<Array<{ key: SprintStatus | ""; label: string }>>(() => {
    const statuses = SPRINTS_VIEW_STATUSES[view];
    return [
      { key: "", label: "Todos" },
      ...statuses.map((s) => ({
        key: s as SprintStatus,
        label: SPRINT_STATUS_LABELS[s] ?? s,
      })),
    ];
  }, [view]);
  return (
    <div
      role="tablist"
      aria-label="Filtrar por estado dentro de la vista"
      className="flex items-center gap-0.5"
    >
      {opts.map((o) => {
        const active = value === o.key;
        const key = o.key || "all";
        return (
          <button
            type="button"
            key={key}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.key)}
            className={
              "text-[10px] px-2 h-6 rounded-md transition " + (
                active
                  ? "bg-primary-100 text-primary-700 font-semibold"
                  : "text-default-500 hover:bg-default-100"
              )
            }
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
