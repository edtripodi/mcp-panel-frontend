import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { Tooltip } from "@heroui/tooltip";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { mcp } from "../../../api/managementClient";
import {
  PLAN_KIND_LABELS, PLAN_PENDING_KIND_COLOR,
  PLAN_PIPELINE_AWAITING_LABELS, PLAN_PRIORITY_LABELS,
  PLAN_STATUS_LABELS, SCOPE_TYPE_LABELS,
} from "../../../api/labels";
import type {
  LocalDev, PlanKind, PlanLite, PlanPriority, SprintLite, Team,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { Pagination } from "../../../components/Pagination";
import { TableColumnsMenu } from "../../../components/TableColumnsMenu";
import {
  getStoredVisibility, setStoredVisibility, type TableColumnSpec,
  type TableColumnVisibility,
} from "../../../lib/tableColumns";
import { FINALIZED_STATUSES, type PlansFilters } from "../types/filters";
import { assigneeLabel } from "../utils/assigneeLabel";
import { formatDateTime } from "../utils/formatDateTime";
import { formatDeadline } from "../utils/formatDeadline";
import { normalizePlansResponse } from "../utils/normalizePlansResponse";
import {
  KIND_COLOR, PRIORITY_COLOR, statusChipProps,
} from "../utils/planChipColors";
import { filtersToServerParams } from "../utils/serializeFilters";
import { PLANS_TABLE_CLASS_NAMES } from "../utils/tableClassNames";

// Responsive: en pantallas estrechas escondemos columnas secundarias.
// Los chips ya son theme-aware (tokens HeroUI), así el modo claro/oscuro
// no necesita tratamiento aparte.
const HIDE_ON_SM = "hidden md:table-cell";
const HIDE_ON_MD = "hidden lg:table-cell";
const PAGE_SIZE = 25;
// 200 = clamp del endpoint. Pedimos completo porque el sort REST es id-desc
// y los views "mis-*" filtran client-side; con menos podríamos perder items
// urgentes detrás de un bloque grande de plans finalizados.
const MINE_LIMIT = 200;
// Ventana de "próximo a vencer" para mine_urgent.
const URGENCY_DEADLINE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

const URGENT_PRIORITY_RANK: Record<PlanPriority, number> = {
  critical: 3, high: 2, med: 1, low: 0,
};
const URGENT_PRIORITIES: ReadonlySet<PlanPriority> = new Set<PlanPriority>([
  "high", "critical",
]);

/** Anota `overdue` para todo plan no finalizado con deadline pasado. No
 *  filtra ni ordena — la criba por urgente / vencido va en cada view. */
function annotateOverdue(items: PlanLite[]): PlanLite[] {
  const now = Date.now();
  return items.map((p) => ({
    ...p,
    overdue: p.overdue ?? (
      p.deadline_at != null
      && !FINALIZED_STATUSES.has(p.status)
      && new Date(p.deadline_at).getTime() < now
    ),
  }));
}

/** Comparator común para los views "mis-*": deadline asc (más cerca primero),
 *  empate por priority desc. Items sin deadline van al final. */
function deadlineThenPriorityCmp(a: PlanLite, b: PlanLite): number {
  const da = a.deadline_at ? new Date(a.deadline_at).getTime() : Infinity;
  const db = b.deadline_at ? new Date(b.deadline_at).getTime() : Infinity;
  if (da !== db) return da - db;
  const ra = a.priority ? URGENT_PRIORITY_RANK[a.priority] : -1;
  const rb = b.priority ? URGENT_PRIORITY_RANK[b.priority] : -1;
  return rb - ra;
}

/** Mis urgentes: no finalizado, NO vencido todavía, deadline en ≤7d Y
 *  priority high/critical. */
function filterUrgent(items: PlanLite[]): PlanLite[] {
  const now = Date.now();
  const cutoff = now + URGENCY_DEADLINE_WINDOW_MS;
  return items
    .filter((p) => {
      if (FINALIZED_STATUSES.has(p.status)) return false;
      if (p.overdue) return false;
      if (!p.deadline_at) return false;
      if (!p.priority || !URGENT_PRIORITIES.has(p.priority)) return false;
      const dl = new Date(p.deadline_at).getTime();
      return dl >= now && dl <= cutoff;
    })
    .sort(deadlineThenPriorityCmp);
}

/** Mis vencidos: no finalizado y deadline ya pasó. */
function filterOverdueMine(items: PlanLite[]): PlanLite[] {
  return items
    .filter((p) => !FINALIZED_STATUSES.has(p.status) && Boolean(p.overdue))
    .sort(deadlineThenPriorityCmp);
}

/** Sentinel keys de los buckets "sin valor" en grouping. Se pintan al final,
 *  con label contextual (CLAUDE.md regla 14). */
const NONE_TEAM_KEY = "__no_team__";
const NONE_SPRINT_KEY = "__no_sprint__";

export interface PlanGroup {
  key: string;
  label: string;
  /** Extra info opcional para el header (ej. slug del team, `scope_id`). */
  secondary?: string;
  items: PlanLite[];
  /** True si es un bucket "sin valor" (team/sprint null). Se pintan al final. */
  isNone: boolean;
}

interface GroupResolvers {
  teamsBySlug: Map<string, Team>;
  sprintsById: Map<number, SprintLite>;
}

function scopeGroupKey(p: PlanLite): string {
  return `${p.scope_type}:${p.scope_id}`;
}

function scopeGroupLabel(p: PlanLite): { label: string; secondary?: string } {
  const typeLabel =
    (SCOPE_TYPE_LABELS as Record<string, { label: string }>)[p.scope_type]
      ?.label ?? p.scope_type;
  if (p.scope_type === "global") {
    return { label: "Global", secondary: undefined };
  }
  return { label: typeLabel, secondary: p.scope_id };
}

/** Agrupa un array de plans por la dimensión pedida. Ordena los grupos por
 *  label asc; los buckets "sin valor" (team/sprint null) van al final. Los
 *  items dentro de cada grupo mantienen el orden en que llegaron (el caller
 *  ya los sortea por created_at desc). */
function groupItems(
  items: PlanLite[],
  mode: PlansTableGroupBy,
  resolvers: GroupResolvers,
): PlanGroup[] {
  const buckets = new Map<string, PlanGroup>();

  const push = (
    key: string,
    build: () => Omit<PlanGroup, "items" | "key">,
    p: PlanLite,
  ) => {
    const existing = buckets.get(key);
    if (existing) {
      existing.items.push(p);
      return;
    }
    const base = build();
    buckets.set(key, {
      key,
      label: base.label,
      secondary: base.secondary,
      isNone: base.isNone,
      items: [p],
    });
  };

  for (const p of items) {
    if (mode === "scope") {
      const key = scopeGroupKey(p);
      push(key, () => {
        const { label, secondary } = scopeGroupLabel(p);
        return { label, secondary, isNone: false };
      }, p);
      continue;
    }
    if (mode === "team") {
      const slug = p.assigned_team_role_slug;
      if (!slug) {
        push(NONE_TEAM_KEY, () => ({
          label: "Sin team asignado",
          isNone: true,
        }), p);
      } else {
        push(slug, () => ({
          label: resolvers.teamsBySlug.get(slug)?.name ?? slug,
          secondary: slug,
          isNone: false,
        }), p);
      }
      continue;
    }
    // sprint
    const sid = p.sprint_id ?? null;
    if (sid == null) {
      push(NONE_SPRINT_KEY, () => ({
        label: "Sin sprint",
        isNone: true,
      }), p);
    } else {
      push(String(sid), () => ({
        label: resolvers.sprintsById.get(sid)?.title ?? `Sprint #${sid}`,
        secondary: `#${sid}`,
        isNone: false,
      }), p);
    }
  }

  const groups = Array.from(buckets.values());
  groups.sort((a, b) => {
    if (a.isNone !== b.isNone) return a.isNone ? 1 : -1;
    return a.label.localeCompare(b.label);
  });
  return groups;
}

// Identidad de la tabla — clave en localStorage para column visibility.
// Bugs y Plans comparten render pero son tableId distintos para que cada uno
// guarde su preferencia.
export type PlansTableColumnKey =
  | "id"
  | "kind"
  | "title"
  | "status"
  | "priority"
  | "scope"
  | "assignee"
  | "deadline"
  | "created_at"
  | "closed_at"
  | "pipeline";

const BASE_COLUMNS: ReadonlyArray<TableColumnSpec<PlansTableColumnKey>> = [
  { key: "id", label: "#", alwaysVisible: true },
  { key: "kind", label: "Tipo" },
  { key: "title", label: "Título", alwaysVisible: true },
  { key: "status", label: "Estado" },
  { key: "priority", label: "Prioridad" },
  { key: "scope", label: "Slug" },
  { key: "assignee", label: "Assignee" },
  { key: "deadline", label: "Deadline" },
  { key: "created_at", label: "Creado", defaultVisible: false },
  { key: "closed_at", label: "Cerrado", defaultVisible: false },
  // OFF por default: sólo aplica a bug/feature_request. Cada página lo
  // prende via columnDefaultOverrides (/bugs, /feature-requests).
  { key: "pipeline", label: "Pipeline", defaultVisible: false },
];

// Anchos absolutos por columna. Se pasan a cada `<TableColumn>` para que el
// layout no dependa del contenido: sin esto, cada `<Table>` de un grupo
// calcula sus propios anchos y las columnas quedan desalineadas entre
// secciones (y también entre modo flat y agrupado). Con `overflow-x-auto`
// en el contenedor, el scroll horizontal absorbe el exceso en pantallas
// chicas.
const COLUMN_WIDTHS: Record<PlansTableColumnKey, number> = {
  id: 70,
  kind: 120,
  title: 380,
  status: 110,
  priority: 110,
  scope: 150,
  assignee: 150,
  deadline: 140,
  created_at: 150,
  closed_at: 150,
  pipeline: 180,
};

function resolveColumns(
  defaultOverrides?: Partial<Record<PlansTableColumnKey, boolean>>,
): ReadonlyArray<TableColumnSpec<PlansTableColumnKey>> {
  if (!defaultOverrides) return BASE_COLUMNS;
  return BASE_COLUMNS.map((c) => {
    const override = defaultOverrides[c.key];
    if (override === undefined || c.alwaysVisible) return c;
    return { ...c, defaultVisible: override };
  });
}

/** Dimensión por la que la tabla puede pivotear cuando renderiza secciones
 *  agrupadas en lugar de una lista plana. */
export type PlansTableGroupBy = "scope" | "team" | "sprint";

export interface PlansTableProps {
  filters: PlansFilters;
  onSelectPlan: (planId: number) => void;
  /** Override del set de kinds enviado al server. Reemplaza `filters.kinds`
   *  en el query param `kind_in`. Pensado para forzar el alcance a nivel
   *  de página (BugsPage: `['bug']`) o por view (PlansPage excluye 'bug'
   *  en active/mine_*). Si es `undefined` se usan `filters.kinds`. */
  kindsOverride?: PlanKind[];
  /** Identidad de la tabla para persistir column visibility en localStorage.
   *  Default 'plans-table'. /bugs pasa 'bugs-table' para mantener prefs
   *  separadas. */
  tableId?: string;
  /** Cambia el `defaultVisible` de columnas puntuales sin modificar la spec
   *  base. /bugs lo usa para que Creado/Cerrado vengan prendidas. */
  columnDefaultOverrides?: Partial<Record<PlansTableColumnKey, boolean>>;
  /** Si se provee, la tabla renderiza secciones agrupadas por esa dimensión
   *  en lugar de una lista plana. Cuando se activa, page_size sube a 100
   *  para que los grupos no queden fragmentados por paginación.
   *  Solo aplica al branch REST (all/active/finalized); los views mine_*
   *  ignoran groupBy (subset ya acotado, no aporta). */
  groupBy?: PlansTableGroupBy;
}

export function PlansTable({
  filters, onSelectPlan, kindsOverride,
  tableId = "plans-table",
  columnDefaultOverrides,
  groupBy,
}: PlansTableProps) {
  const columns = useMemo(
    () => resolveColumns(columnDefaultOverrides),
    [columnDefaultOverrides],
  );
  const [columnVisibility, setColumnVisibility] = useState<
    TableColumnVisibility<PlansTableColumnKey>
  >(() => getStoredVisibility(tableId, columns));

  // Re-leer storage si cambia el tableId (Plans → Bugs en navegación SPA).
  useEffect(() => {
    setColumnVisibility(getStoredVisibility(tableId, columns));
  }, [tableId, columns]);

  const handleColumnVisibilityChange = (
    next: TableColumnVisibility<PlansTableColumnKey>,
  ) => {
    setColumnVisibility(next);
    setStoredVisibility(tableId, next);
  };

  const isCol = (k: PlansTableColumnKey) => columnVisibility[k] !== false;
  const isMineUrgent = filters.view === "mine_urgent";
  const isMineOverdue = filters.view === "mine_overdue";
  const isMine = isMineUrgent || isMineOverdue;

  // mine_* usa un subset acotado con criterio propio (deadline+priority) y
  // groupBy no aporta ahí — lo ignoramos internamente para no acoplar la
  // decisión al consumidor.
  const effectiveGroupBy: PlansTableGroupBy | undefined = isMine
    ? undefined : groupBy;
  // Cuando se agrupa, subimos page_size al cap útil (100) para que los grupos
  // no queden fragmentados por paginación. 200 es el cap del BE pero 100
  // equilibra payload sin sacrificar cobertura.
  const effectivePageSize = effectiveGroupBy ? 100 : PAGE_SIZE;

  // Paginación offset-based (sprint-39 / BE migrado). Solo aplica al branch
  // REST (active/finalized/all). Los views mis-* piden un set único de
  // MINE_LIMIT items y filtran/ordenan client-side, sin pasar por page.
  const [page, setPage] = useState<number>(1);

  // Hash del scope efectivo del query (filtros + override + groupBy) como
  // queryKey discriminator. Cambios resetean a la página 1.
  const overrideKey = kindsOverride ? kindsOverride.join(",") : "none";
  const groupKey = effectiveGroupBy ?? "flat";
  const filterKey = useMemo(
    () => `${JSON.stringify(filters)}|kinds:${overrideKey}|group:${groupKey}`,
    [filters, overrideKey, groupKey],
  );

  useEffect(() => {
    setPage(1);
  }, [filterKey]);

  // Tie-breaker estable cuando dos plans comparten created_at exacto (poco
  // probable en prod, pero ocurre en seeds/tests). id mayor = creado más
  // tarde (auto-increment).
  const createdAtDescCmp = (a: PlanLite, b: PlanLite): number => {
    const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
    const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
    if (ta !== tb) return tb - ta;
    return b.id - a.id;
  };

  // Branch del data source según view:
  //  - active / finalized / all → REST GET /plans (con filtros, offset pagination).
  //  - mine_urgent / mine_overdue → mismo REST GET /plans?mine_only=true.
  //    Filtro y sort client-side (ver `filterUrgent` / `filterOverdueMine`).
  const restQuery = useQuery({
    queryKey: ["getListarPlans", filterKey, page],
    queryFn: async () => {
      const params = filtersToServerParams(filters, {
        page,
        page_size: effectivePageSize,
        kindsOverride,
      });
      const raw = (await mcp.get("/api/management/plans", { params })).data;
      return normalizePlansResponse(raw);
    },
    enabled: !isMine,
  });

  // mine_*: una sola fetch con `mine_only=true` y page_size=MINE_LIMIT
  // (200, cap del BE). El BE resuelve al caller desde el JWT. Sobre el
  // resultado anotamos `overdue`; el filtrado al subset urgente/vencido
  // lo hacemos en el `filtered` useMemo según view.
  const mineQuery = useQuery({
    queryKey: [
      "getMisPlans",
      filters.status || "any",
      overrideKey !== "none" ? overrideKey : (filters.kinds.join(",") || "any"),
    ],
    queryFn: async () => {
      const params = filtersToServerParams(
        { ...filters, mine_only: true },
        { page: 1, page_size: MINE_LIMIT, kindsOverride },
      );
      const raw = (await mcp.get("/api/management/plans", { params })).data;
      return annotateOverdue(normalizePlansResponse(raw).items);
    },
    enabled: isMine,
  });

  const isLoading = isMine ? mineQuery.isLoading : restQuery.isLoading;
  const isFetching = isMine ? mineQuery.isFetching : restQuery.isFetching;
  const error = isMine ? mineQuery.error : restQuery.error;

  // Lista de devs: resolver assignee_id → nombre para etiquetar filas.
  const { data: devsList } = useQuery({
    queryKey: ["getListarDevsResolver"],
    queryFn: async () => (
      await mcp.get<LocalDev[]>("/api/management/devs")
    ).data,
    staleTime: 5 * 60 * 1000,
  });
  const devsById = useMemo(() => {
    const map = new Map<number, LocalDev>();
    for (const d of devsList ?? []) {
      if (d) map.set(d.id, d);
    }
    return map;
  }, [devsList]);

  // Resolvers para labels de grupos. Comparten queryKey con TeamRoleFilter
  // (PlansFilters.tsx) y SelectSprint.tsx — TanStack Query dedupica la fetch
  // en el mismo cache. `enabled` acota el trabajo a los modos que los usan.
  const { data: teamsList } = useQuery({
    queryKey: ["getListarTeamsPicker"],
    queryFn: async () => (await mcp.get<Team[]>("/api/management/teams")).data,
    staleTime: 60_000,
    enabled: effectiveGroupBy === "team",
  });
  const teamsBySlug = useMemo(() => {
    const map = new Map<string, Team>();
    for (const t of teamsList ?? []) {
      if (t) map.set(t.slug, t);
    }
    return map;
  }, [teamsList]);

  const { data: mineSprintsList } = useQuery({
    queryKey: ["getListarMisSprints"],
    queryFn: async () => (
      await mcp.get<SprintLite[]>("/api/management/sprints/mine")
    ).data,
    staleTime: 60_000,
    enabled: effectiveGroupBy === "sprint",
  });
  const sprintsById = useMemo(() => {
    const map = new Map<number, SprintLite>();
    for (const s of mineSprintsList ?? []) {
      if (s) map.set(s.id, s);
    }
    return map;
  }, [mineSprintsList]);

  // Filtros + sort client-side por view:
  //  - all: sin filtro de status, sort by created_at desc.
  //  - active/finalized: split por status, sort by created_at desc.
  //    Importante: ahora con paginación offset el "active" y "finalized"
  //    operan SOLO sobre los items de la página actual, no sobre un
  //    acumulado. Si queremos exactitud por status, el filtro debería ir
  //    server-side via `filters.status` — el view es UX, no acota la query.
  //  - mine_urgent: subset urgente, sort by deadline asc → priority desc.
  //  - mine_overdue: subset vencido, sort by deadline asc → priority desc.
  //  - `q`: búsqueda por título (CLAUDE.md regla 23: autorizado).
  const filtered = useMemo(() => {
    if (filters.view === "mine_urgent") {
      let arr = filterUrgent(mineQuery.data ?? []);
      const q = filters.q.trim().toLowerCase();
      if (q) arr = arr.filter((p) => p.title?.toLowerCase().includes(q));
      return arr;
    }
    if (filters.view === "mine_overdue") {
      let arr = filterOverdueMine(mineQuery.data ?? []);
      const q = filters.q.trim().toLowerCase();
      if (q) arr = arr.filter((p) => p.title?.toLowerCase().includes(q));
      return arr;
    }
    let arr = restQuery.data?.items ?? [];
    if (filters.view === "active") {
      arr = arr.filter((p) => !FINALIZED_STATUSES.has(p.status));
    } else if (filters.view === "finalized") {
      arr = arr.filter((p) => FINALIZED_STATUSES.has(p.status));
    }
    const q = filters.q.trim().toLowerCase();
    if (q) arr = arr.filter((p) => p.title?.toLowerCase().includes(q));
    return [...arr].sort(createdAtDescCmp);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restQuery.data, mineQuery.data, filters.q, filters.view]);

  // Grouping presentacional sobre `filtered`. Solo se calcula cuando el modo
  // está activo y no estamos en mine_* (isMine ya lo neutraliza vía
  // effectiveGroupBy). Los grupos operan sobre la página actual — CLAUDE.md
  // regla 23 (filtrado server-side) sigue vigente porque acá el grouping
  // pivotea sobre el subset ya paginado, no acota la query.
  const groups = useMemo<PlanGroup[] | null>(() => {
    if (!effectiveGroupBy) return null;
    return groupItems(filtered, effectiveGroupBy, { teamsBySlug, sprintsById });
  }, [effectiveGroupBy, filtered, teamsBySlug, sprintsById]);

  if (isLoading && !restQuery.data && !mineQuery.data) {
    return (
      <Spinner
        size="sm"
        label={
          isMineUrgent ? "Cargando tus urgentes…" :
          isMineOverdue ? "Cargando tus vencidos…" :
          "Cargando plans…"
        }
      />
    );
  }
  if (error) return <ApiErrorMessage error={error} />;
  if (filtered.length === 0) {
    return (
      <p className="text-default-500 mt-2">
        {filters.id ? (
          <>
            No existe el plan <code>#{filters.id}</code> o no tenés permisos
            para verlo.
          </>
        ) : isMineUrgent
          ? "No tenés plans próximos a vencer con prioridad alta. Tranqui por ahora."
          : isMineOverdue
          ? "Sin vencidos. Bien hecho."
          : "No hay plans que matcheen estos filtros."}
      </p>
    );
  }

  // Subset visible y orden de columnas según prefs del user. Header y row
  // body usan API dinámica de HeroUI/React Aria: una sola fuente de verdad
  // para qué columnas se renderizan.
  const visibleColumns = columns.filter((c) => isCol(c.key));

  const responsiveClass = (key: PlansTableColumnKey): string => {
    switch (key) {
      case "status":
      case "assignee":
        return HIDE_ON_SM;
      case "priority":
      case "scope":
      case "deadline":
      case "created_at":
      case "closed_at":
      case "pipeline":
        return HIDE_ON_MD;
      default:
        return "";
    }
  };

  // Resumen del contador: mine usa el total client-side de mineQuery; rest
  // muestra "X mostrados · total Y · pág. N de M" usando la metadata del BE.
  const restTotal = restQuery.data?.total ?? 0;
  const restTotalPages = restQuery.data?.total_pages ?? 1;
  const restPageSize = restQuery.data?.page_size ?? PAGE_SIZE;

  // Renderer de una tabla dado un array de items. Se usa una vez para el
  // branch flat y N veces (una por grupo) para el branch agrupado.
  const renderTable = (items: PlanLite[], ariaLabel: string) => (
    <Table
      aria-label={ariaLabel}
      removeWrapper
      classNames={PLANS_TABLE_CLASS_NAMES}
      selectionMode="single"
      onRowAction={(key) => onSelectPlan(Number(key))}
    >
      <TableHeader columns={visibleColumns}>
        {(col) => (
          <TableColumn
            key={col.key}
            className={responsiveClass(col.key)}
            width={COLUMN_WIDTHS[col.key]}
          >
            {col.label === "#" ? "#" : col.label}
          </TableColumn>
        )}
      </TableHeader>
      <TableBody items={items}>
        {(p) => (
          <TableRow key={p.id} className="cursor-pointer">
            {(columnKey) => (
              <TableCell
                className={responsiveClass(columnKey as PlansTableColumnKey)}
              >
                {renderCellContent(
                  p,
                  columnKey as PlansTableColumnKey,
                  devsById,
                  {
                    showStatusInline: isCol("status"),
                    showPriorityInline: isCol("priority"),
                  },
                )}
              </TableCell>
            )}
          </TableRow>
        )}
      </TableBody>
    </Table>
  );

  return (
    <div className="flex flex-col h-full gap-2">
      <div className="flex items-center justify-between gap-2 flex-wrap flex-shrink-0">
        <p className="text-xs text-default-500">
          {isMine ? (
            <>
              {filtered.length} plan{filtered.length === 1 ? "" : "s"}
              {isMineUrgent && <> · deadline en ≤7d + priority high/critical</>}
              {isMineOverdue && <> · vencidos (deadline pasado)</>}
            </>
          ) : (
            <>
              {filtered.length} de {restTotal}
              {restTotalPages > 1 && <> · pág. {page} de {restTotalPages}</>}
              {groups && (
                <> · {groups.length} grupo{groups.length === 1 ? "" : "s"}</>
              )}
              {restTotal !== restPageSize * (page - 1) + filtered.length
                && filters.q && (
                  <> · filtrado client-side</>
                )}
            </>
          )}
        </p>
        <TableColumnsMenu
          columns={columns}
          value={columnVisibility}
          onChange={handleColumnVisibilityChange}
        />
      </div>
      <div className="flex-1 min-h-0 overflow-auto">
        {groups ? (
          <div className="flex flex-col gap-4">
            {groups.map((g) => (
              <section key={g.key} aria-label={g.label}>
                <header
                  className={
                    "flex items-center gap-2 px-3 py-2 bg-content2 "
                    + "border-b border-divider rounded-t-md flex-wrap"
                  }
                >
                  <span className="text-sm font-semibold text-foreground">
                    {g.label}
                  </span>
                  {g.secondary && (
                    <code className="text-xs text-default-500">
                      {g.secondary}
                    </code>
                  )}
                  <Chip
                    size="sm"
                    variant="flat"
                    color={g.isNone ? "default" : "primary"}
                  >
                    {g.items.length}
                  </Chip>
                </header>
                {renderTable(g.items, `Plans — ${g.label}`)}
              </section>
            ))}
          </div>
        ) : (
          renderTable(filtered, "Plans")
        )}
      </div>

      {!isMine && (
        <div className="flex-shrink-0">
          <Pagination
            page={page}
            totalPages={restTotalPages}
            isFetching={isFetching}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}

function renderCellContent(
  p: PlanLite,
  columnKey: PlansTableColumnKey,
  devsById: Map<number, LocalDev>,
  inlineChips: { showStatusInline: boolean; showPriorityInline: boolean },
): React.ReactNode {
  switch (columnKey) {
    case "id":
      return <code className="text-xs text-default-600">#{p.id}</code>;
    case "kind":
      return (
        <Chip size="sm" variant="flat" color={KIND_COLOR[p.kind]}>
          {PLAN_KIND_LABELS[p.kind] ?? p.kind}
        </Chip>
      );
    case "title":
      return (
        <div className="flex flex-col">
          <span className="text-sm">{p.title}</span>
          {p.parent_plan_id && (
            <span className="text-xs text-default-400">
              sub-plan de #{p.parent_plan_id}
            </span>
          )}
          <div className="flex md:hidden gap-1 mt-1">
            {inlineChips.showStatusInline && (
              <Chip size="sm" {...statusChipProps(p.status)}>
                {PLAN_STATUS_LABELS[p.status] ?? p.status}
              </Chip>
            )}
            {inlineChips.showPriorityInline && p.priority && (
              <Chip size="sm" variant="bordered" color={PRIORITY_COLOR[p.priority]}>
                {PLAN_PRIORITY_LABELS[p.priority]}
              </Chip>
            )}
          </div>
        </div>
      );
    case "status":
      return (
        <Chip size="sm" {...statusChipProps(p.status)}>
          {PLAN_STATUS_LABELS[p.status] ?? p.status}
        </Chip>
      );
    case "priority":
      return p.priority ? (
        <Chip
          size="sm"
          variant={p.priority === "critical" || p.priority === "high"
            ? "flat" : "bordered"}
          color={PRIORITY_COLOR[p.priority]}
        >
          {PLAN_PRIORITY_LABELS[p.priority]}
        </Chip>
      ) : (
        <span className="text-default-400 text-xs">Sin prioridad</span>
      );
    case "scope":
      return (
        <Tooltip content={`${p.scope_type}:${p.scope_id}`}>
          <code className="text-xs">
            {p.scope_type === "global" ? "global" :
              p.scope_type === "cross" ? `cross:${p.scope_id}` :
              p.scope_id}
          </code>
        </Tooltip>
      );
    case "assignee": {
      const a = assigneeLabel(p, devsById);
      if (!a) return <span className="text-default-400 text-xs">sin asignar</span>;
      return (
        <div className="flex items-center gap-1">
          <span className="text-sm">{a.label}</span>
          {a.isSelf && <Chip size="sm" variant="flat" color="primary">vos</Chip>}
        </div>
      );
    }
    case "deadline":
      return (
        <div className="flex flex-col gap-1">
          <span className={
            p.overdue
              ? "text-xs text-danger font-medium"
              : "text-xs text-default-600"
          }>
            {formatDeadline(p.deadline_at)}
          </span>
          {p.overdue && (
            <Chip
              size="sm"
              variant="flat"
              color="danger"
              startContent={<AlertTriangle size={12} />}
            >
              Vencido
            </Chip>
          )}
        </div>
      );
    case "created_at":
      return (
        <span className="text-xs text-default-600">
          {formatDateTime(p.created_at)}
        </span>
      );
    case "closed_at":
      // PlanLite no expone closed_at; usamos updated_at como proxy cuando el
      // status ya está finalizado. Fallback contextual (CLAUDE.md regla 14).
      return FINALIZED_STATUSES.has(p.status) ? (
        <span className="text-xs text-default-600">
          {formatDateTime(p.updated_at)}
        </span>
      ) : (
        <span className="text-default-400 text-xs">Aún abierto</span>
      );
    case "pipeline": {
      // Sólo aplica a bug/feature_request. Backend viejo o kind sin
      // pipeline caen a "—" (nada roto).
      const pl = p.pipeline;
      if (!pl) {
        return <span className="text-default-400 text-xs">—</span>;
      }
      if (pl.awaiting && pl.pending_kind) {
        return (
          <Tooltip
            content={
              `Job #${pl.job_id} · ${pl.job_status}`
              + (pl.stage ? ` · stage ${pl.stage}` : "")
            }
          >
            <Chip
              size="sm"
              variant="flat"
              color={PLAN_PENDING_KIND_COLOR[pl.pending_kind]}
            >
              {PLAN_PIPELINE_AWAITING_LABELS[pl.awaiting]}
            </Chip>
          </Tooltip>
        );
      }
      // Pipeline abierto sin bloqueo humano: mostramos ese estado
      // "silencioso" — información útil aunque no accionable.
      return (
        <Tooltip
          content={
            `Job #${pl.job_id} · ${pl.job_status}`
            + (pl.stage ? ` · stage ${pl.stage}` : "")
          }
        >
          <span className="text-default-400 text-xs">Pipeline corriendo</span>
        </Tooltip>
      );
    }
  }
}

