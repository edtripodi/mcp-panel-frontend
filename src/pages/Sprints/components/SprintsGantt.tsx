import { Button } from "@heroui/button";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import {
  memo, useCallback, useEffect, useMemo, useRef, useState,
} from "react";
import {
  scopeTypeLabel, sprintStatusLabel,
} from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type { SprintLite } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { formatDate } from "../../Plans/utils/formatDateTime";
import type { SprintsFiltersState } from "../types/filters";
import {
  autoGranularity, buildGanttRange, buildMonthBand, buildTicks,
  type GanttGranularity, type GanttRange,
  isoToLeftPx, nowLeftPx, rangeWidthPx,
} from "../utils/ganttScale";
import { filtersToServerParams } from "../utils/serializeFilters";

const LEFT_COL_WIDTH = 280;
const ROW_HEIGHT = 36;
const HEADER_MONTH_HEIGHT = 22;
const HEADER_TICK_HEIGHT = 26;
const HEADER_TOTAL_HEIGHT = HEADER_MONTH_HEIGHT + HEADER_TICK_HEIGHT;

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

export interface SprintsGanttProps {
  filters: SprintsFiltersState;
  onSelectSprint: (sprintId: number) => void;
}

export function SprintsGantt({
  filters, onSelectSprint,
}: SprintsGanttProps) {
  const [granularity, setGranularity] =
    useState<GanttGranularity | "auto">("auto");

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

  const sprints: SprintLite[] = useMemo(() => {
    const raw = (data ?? []).filter(Boolean);
    const filtered = !mineOnly ? raw : raw.filter((s) => {
      if (filters.status && s.status !== filters.status) return false;
      if (filters.scopeType && s.scope_type !== filters.scopeType) return false;
      if (filters.scopeId && s.scope_id !== filters.scopeId) return false;
      if (filters.ownerTeamSlug
          && s.owner_team_role_slug !== filters.ownerTeamSlug) return false;
      return true;
    });
    return [...filtered].sort((a, b) => {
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

  const totalRowsHeight = sprints.length * ROW_HEIGHT;

  return (
    <div className="flex flex-col h-full border border-divider rounded-md bg-content1 overflow-hidden">
      <Toolbar
        count={sprints.length}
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
            className="flex-shrink-0 border-b border-divider px-3 flex items-end pb-1"
            style={{ height: HEADER_TOTAL_HEIGHT }}
          >
            <span className="text-xs uppercase tracking-wide text-default-500 font-semibold">
              Sprint
            </span>
          </div>
          <div
            ref={leftScrollRef}
            onScroll={handleLeftScroll}
            className="flex-1 overflow-y-auto overflow-x-hidden [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
          >
            {sprints.map((s) => (
              <SprintLeftCell
                key={s.id}
                sprint={s}
                onSelect={onSelectSprint}
              />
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

              {sprints.map((s, idx) => (
                <SprintBarRow
                  key={s.id}
                  sprint={s}
                  topPx={idx * ROW_HEIGHT}
                  range={range}
                  onSelect={onSelectSprint}
                />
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

interface SprintLeftCellProps {
  sprint: SprintLite;
  onSelect: (id: number) => void;
}

const SprintLeftCell = memo(function SprintLeftCell({
  sprint, onSelect,
}: SprintLeftCellProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(sprint.id)}
      className="w-full text-left border-b border-divider/40 hover:bg-default-100 px-3 flex items-center gap-2"
      style={{ height: ROW_HEIGHT }}
      title={`${sprintStatusLabel(sprint.status)} · ${sprint.title}`}
    >
      <span
        className={`inline-block w-2 h-2 rounded-full flex-shrink-0 ${dotClass(sprint.status)}`}
        aria-label={sprintStatusLabel(sprint.status)}
      />
      <div className="flex flex-col min-w-0 flex-1">
        <span className="text-xs font-medium text-foreground truncate">
          {sprint.title}
        </span>
        <span className="text-[10px] text-default-500 truncate">
          {scopeTypeLabel(sprint.scope_type)} · {sprint.owner_team_role_slug}
        </span>
      </div>
    </button>
  );
});

interface SprintBarRowProps {
  sprint: SprintLite;
  topPx: number;
  range: GanttRange;
  onSelect: (id: number) => void;
}

const SprintBarRow = memo(function SprintBarRow({
  sprint, topPx, range, onSelect,
}: SprintBarRowProps) {
  const leftPx = isoToLeftPx(sprint.starts_at, range);
  const widthPx = rangeWidthPx(sprint.starts_at, sprint.ends_at, range);
  const tooltipText =
    `${sprint.title}\n` +
    `${formatDate(sprint.starts_at)} → ${formatDate(sprint.ends_at)}\n` +
    `${scopeTypeLabel(sprint.scope_type)}: ${sprint.scope_id}\n` +
    `#${sprint.id} · ${sprint.slug}`;
  return (
    <div
      className="absolute left-0 right-0 border-b border-divider/40"
      style={{ top: topPx, height: ROW_HEIGHT }}
    >
      <button
        type="button"
        onClick={() => onSelect(sprint.id)}
        title={tooltipText}
        className={
          "absolute rounded-md border shadow-sm flex items-center px-2 text-[11px] font-medium truncate hover:brightness-110 " +
          barClass(sprint.status)
        }
        style={{
          left: leftPx,
          width: widthPx,
          top: 6,
          height: ROW_HEIGHT - 12,
        }}
      >
        <span className="truncate">{sprint.title}</span>
      </button>
    </div>
  );
});
