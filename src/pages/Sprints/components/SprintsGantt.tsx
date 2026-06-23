import { Button } from "@heroui/button";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight } from "lucide-react";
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
const TEAM_HEADER_HEIGHT = 30;
const HEADER_MONTH_HEIGHT = 22;
const HEADER_TICK_HEIGHT = 26;
const HEADER_TOTAL_HEIGHT = HEADER_MONTH_HEIGHT + HEADER_TICK_HEIGHT;
const INDENT_PX = 16;
const ROW_BASE_PADDING_PX = 8;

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

interface SprintRow {
  kind: "sprint";
  sprint: SprintLite;
  depth: number;
  hasChildren: boolean;
  isExpanded: boolean;
  topPx: number;
  heightPx: number;
}
interface TeamHeaderRow {
  kind: "team_header";
  teamSlug: string;
  teamName: string;
  count: number;
  isCollapsed: boolean;
  topPx: number;
  heightPx: number;
}

const COLLAPSED_TEAMS_STORAGE_KEY = "mcp-panel:sprints-gantt-collapsed-teams";

function loadCollapsedTeams(): Set<string> {
  try {
    const raw = localStorage.getItem(COLLAPSED_TEAMS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((s): s is string => typeof s === "string"));
  } catch {
    return new Set();
  }
}

function persistCollapsedTeams(set: Set<string>): void {
  try {
    localStorage.setItem(
      COLLAPSED_TEAMS_STORAGE_KEY,
      JSON.stringify([...set]),
    );
  } catch {
    // localStorage puede fallar por quota o estar deshabilitado — no romper UI.
  }
}
type GanttRow = SprintRow | TeamHeaderRow;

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
  const [collapsedTeams, setCollapsedTeams] =
    useState<Set<string>>(loadCollapsedTeams);

  const handleToggleExpand = useCallback((sprintId: number) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(sprintId)) next.delete(sprintId);
      else next.add(sprintId);
      return next;
    });
  }, []);

  const handleToggleTeam = useCallback((slug: string) => {
    setCollapsedTeams((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      persistCollapsedTeams(next);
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

  // Construcción del árbol: agrupamos los root sprints por owner_team y
  // colgamos los hijos debajo del padre (si está expandido). Children con
  // parent_sprint_id que apunta fuera del dataset visible se promueven a
  // root para no perderlos.
  const rows: GanttRow[] = useMemo(() => {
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

    const groupedByTeam = new Map<string, SprintLite[]>();
    for (const r of rootSprints) {
      const slug = r.owner_team_role_slug || "—";
      const list = groupedByTeam.get(slug) ?? [];
      list.push(r);
      groupedByTeam.set(slug, list);
    }

    const teamSlugs = [...groupedByTeam.keys()].sort((a, b) => {
      const na = teamNameBySlug.get(a) ?? a;
      const nb = teamNameBySlug.get(b) ?? b;
      return na.localeCompare(nb, "es");
    });

    const acc: GanttRow[] = [];
    let y = 0;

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

    for (const slug of teamSlugs) {
      const roots = (groupedByTeam.get(slug) ?? []).slice().sort(sortByStart);
      const isCollapsed = collapsedTeams.has(slug);
      acc.push({
        kind: "team_header",
        teamSlug: slug,
        teamName: teamNameBySlug.get(slug) ?? slug,
        count: roots.length,
        isCollapsed,
        topPx: y,
        heightPx: TEAM_HEADER_HEIGHT,
      });
      y += TEAM_HEADER_HEIGHT;
      if (!isCollapsed) {
        for (const r of roots) pushSprintRecursive(r, 0);
      }
    }

    return acc;
  }, [sprints, expanded, collapsedTeams, teamNameBySlug]);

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
            {rows.map((row) => (
              row.kind === "team_header"
                ? (
                  <TeamHeaderLeftCell
                    key={`team-${row.teamSlug}`}
                    row={row}
                    onToggle={handleToggleTeam}
                  />
                )
                : (
                  <SprintLeftCell
                    key={`sprint-${row.sprint.id}`}
                    row={row}
                    onSelect={onSelectSprint}
                    onToggleExpand={handleToggleExpand}
                  />
                )
            ))}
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

              {rows.map((row) => (
                row.kind === "team_header"
                  ? (
                    <TeamHeaderRightBand
                      key={`team-band-${row.teamSlug}`}
                      row={row}
                    />
                  )
                  : (
                    <SprintBarRow
                      key={`bar-${row.sprint.id}`}
                      row={row}
                      range={range}
                      onSelect={onSelectSprint}
                    />
                  )
              ))}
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
}

function Toolbar({
  count, granularity, resolved, onGranularity,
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
    <div className="flex items-center justify-between gap-3 px-3 py-2 border-b border-divider bg-content1 flex-shrink-0">
      <p className="text-xs text-default-500">
        {count} sprint{count === 1 ? "" : "s"}
        {granularity === "auto" && (
          <span className="ml-1 text-default-400">
            · escala {resolvedLabel.toLowerCase()}
          </span>
        )}
      </p>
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

interface TeamHeaderLeftCellProps {
  row: TeamHeaderRow;
  onToggle: (teamSlug: string) => void;
}

const TeamHeaderLeftCell = memo(function TeamHeaderLeftCell({
  row, onToggle,
}: TeamHeaderLeftCellProps) {
  return (
    <button
      type="button"
      onClick={() => onToggle(row.teamSlug)}
      aria-expanded={!row.isCollapsed}
      aria-label={
        row.isCollapsed
          ? `Expandir sprints de ${row.teamName}`
          : `Contraer sprints de ${row.teamName}`
      }
      className="w-full border-b border-divider/60 bg-default-100/60 hover:bg-default-200/60 px-3 flex items-center gap-1.5 text-left"
      style={{ height: row.heightPx }}
      title={`${row.teamName} · ${row.teamSlug}`}
    >
      <span className="w-4 h-4 flex items-center justify-center text-default-500 flex-shrink-0">
        {row.isCollapsed
          ? <ChevronRight size={14} />
          : <ChevronDown size={14} />}
      </span>
      <span className="text-xs font-semibold uppercase tracking-wide text-default-600 truncate">
        {row.teamName}
      </span>
      <span className="text-[10px] text-default-500 flex-shrink-0">
        ({row.count})
      </span>
    </button>
  );
});

interface TeamHeaderRightBandProps {
  row: TeamHeaderRow;
}

const TeamHeaderRightBand = memo(function TeamHeaderRightBand({
  row,
}: TeamHeaderRightBandProps) {
  return (
    <div
      className="absolute left-0 right-0 bg-default-100/60 border-b border-divider/60 pointer-events-none"
      style={{ top: row.topPx, height: row.heightPx }}
    />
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
  const indentPx = ROW_BASE_PADDING_PX + depth * INDENT_PX;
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
