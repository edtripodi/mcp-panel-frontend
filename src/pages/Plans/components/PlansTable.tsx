import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { Tooltip } from "@heroui/tooltip";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ChevronDown } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { mcp } from "../../../api/managementClient";
import {
  PLAN_KIND_LABELS, PLAN_PRIORITY_LABELS, PLAN_STATUS_LABELS,
} from "../../../api/labels";
import type { LocalDev, PlanKind, PlanLite, PlanPriority } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { TableColumnsMenu } from "../../../components/TableColumnsMenu";
import {
  getStoredVisibility, setStoredVisibility, type TableColumnSpec,
  type TableColumnVisibility,
} from "../../../lib/tableColumns";
import { FINALIZED_STATUSES, type PlansFilters } from "../types/filters";
import { assigneeLabel } from "../utils/assigneeLabel";
import { formatDateTime } from "../utils/formatDateTime";
import { formatDeadline } from "../utils/formatDeadline";
import {
  normalizePlansResponse, type PlansPage,
} from "../utils/normalizePlansResponse";
import {
  KIND_COLOR, PRIORITY_COLOR, STATUS_COLOR,
} from "../utils/planChipColors";
import { filtersToServerParams } from "../utils/serializeFilters";
import { PLANS_TABLE_CLASS_NAMES } from "../utils/tableClassNames";

// Responsive: en pantallas estrechas escondemos columnas secundarias.
// Los chips ya son theme-aware (tokens HeroUI), así el modo claro/oscuro
// no necesita tratamiento aparte.
const HIDE_ON_SM = "hidden md:table-cell";
const HIDE_ON_MD = "hidden lg:table-cell";
const PAGE_SIZE = 50;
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
  | "closed_at";

const BASE_COLUMNS: ReadonlyArray<TableColumnSpec<PlansTableColumnKey>> = [
  { key: "id", label: "#", alwaysVisible: true },
  { key: "kind", label: "Tipo" },
  { key: "title", label: "Título", alwaysVisible: true },
  { key: "status", label: "Estado" },
  { key: "priority", label: "Prioridad" },
  { key: "scope", label: "Scope" },
  { key: "assignee", label: "Assignee" },
  { key: "deadline", label: "Deadline" },
  { key: "created_at", label: "Creado", defaultVisible: false },
  { key: "closed_at", label: "Cerrado", defaultVisible: false },
];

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
}

export function PlansTable({
  filters, onSelectPlan, kindsOverride,
  tableId = "plans-table",
  columnDefaultOverrides,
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

  // Cursor pagination ephemeral — solo aplica al branch REST (active/finalized/
  // all). Los views mis-* piden un set único de MINE_LIMIT items y filtran/
  // ordenan client-side, sin pasar por accumulated.
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [accumulated, setAccumulated] = useState<PlanLite[]>([]);

  // Hash del scope efectivo del query (filtros + override) como queryKey
  // discriminator. Cambios resetean cursor.
  const overrideKey = kindsOverride ? kindsOverride.join(",") : "none";
  const filterKey = useMemo(
    () => `${JSON.stringify(filters)}|kinds:${overrideKey}`,
    [filters, overrideKey],
  );

  useEffect(() => {
    setCursor(undefined);
    setAccumulated([]);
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
  //  - active / finalized → REST GET /plans (con filtros, cursor pagination).
  //  - mine_urgent / mine_overdue → mismo REST GET /plans?mine_only=true.
  //    Filtro y sort client-side (ver `filterUrgent` / `filterOverdueMine`).
  const restQuery = useQuery({
    queryKey: ["getListarPlans", filterKey, cursor ?? "start"],
    queryFn: async () => {
      const params = filtersToServerParams(filters, {
        limit: PAGE_SIZE,
        cursor,
        kindsOverride,
      });
      const raw = (await mcp.get<
        | PlanLite[]
        | { items?: PlanLite[]; results?: PlanLite[]; next_cursor?: string | null }
      >("/api/management/plans", { params })).data;
      return normalizePlansResponse(raw);
    },
    enabled: !isMine,
  });

  // mine_*: una sola fetch con `mine_only=true`. El BE resuelve al caller
  // desde el JWT. Sobre el resultado anotamos `overdue`; el filtrado al
  // subset urgente/vencido lo hacemos en el `filtered` useMemo según view.
  const mineQuery = useQuery({
    queryKey: [
      "getMisPlans",
      filters.status || "any",
      overrideKey !== "none" ? overrideKey : (filters.kinds.join(",") || "any"),
    ],
    queryFn: async () => {
      const params = filtersToServerParams(
        { ...filters, mine_only: true },
        { limit: MINE_LIMIT, kindsOverride },
      );
      const raw = (await mcp.get<
        | PlanLite[]
        | { items?: PlanLite[]; results?: PlanLite[]; next_cursor?: string | null }
      >("/api/management/plans", { params })).data;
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

  // Acumulación de páginas: SOLO para REST. Los views mis-* leen mineQuery.data
  // directo en `filtered` — no pasan por accumulated, así toggles de filtros que
  // no estén en mineQuery.queryKey (mine_only, priority, scope, etc.) no
  // dejan la tabla vacía mientras el cache no cambia.
  useEffect(() => {
    if (isMine) return;
    if (!restQuery.data) return;
    setAccumulated((prev) => {
      if (cursor === undefined) return restQuery.data.items;
      // Anti-doble-append: chequeamos que el último id sea distinto.
      const prevLastId = prev[prev.length - 1]?.id;
      const incomingFirstId = restQuery.data.items[0]?.id;
      if (prev.length > 0 && prevLastId === incomingFirstId) return prev;
      return [...prev, ...restQuery.data.items];
    });
  }, [restQuery.data, cursor, isMine]);

  // Filtros + sort client-side por view:
  //  - all: sin filtro de status, sort by created_at desc.
  //  - active/finalized: split por status, sort by created_at desc.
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
    let arr = accumulated;
    if (filters.view === "active") {
      arr = arr.filter((p) => !FINALIZED_STATUSES.has(p.status));
    } else if (filters.view === "finalized") {
      arr = arr.filter((p) => FINALIZED_STATUSES.has(p.status));
    }
    const q = filters.q.trim().toLowerCase();
    if (q) arr = arr.filter((p) => p.title?.toLowerCase().includes(q));
    return [...arr].sort(createdAtDescCmp);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accumulated, mineQuery.data, filters.q, filters.view]);

  if (isLoading && accumulated.length === 0) {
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
        {isMineUrgent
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
        return HIDE_ON_MD;
      default:
        return "";
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="text-xs text-default-500">
          {filtered.length} plan{filtered.length === 1 ? "" : "s"}
          {isMineUrgent && <> · deadline en ≤7d + priority high/critical</>}
          {isMineOverdue && <> · vencidos (deadline pasado)</>}
          {(() => {
            const sourceLen = isMine
              ? (mineQuery.data?.length ?? 0)
              : accumulated.length;
            return filters.q && sourceLen !== filtered.length ? (
              <> · filtrado client-side de {sourceLen}</>
            ) : null;
          })()}
        </p>
        <TableColumnsMenu
          columns={columns}
          value={columnVisibility}
          onChange={handleColumnVisibilityChange}
        />
      </div>
      <div className="overflow-x-auto">
        <Table
          aria-label="Plans"
          removeWrapper
          classNames={PLANS_TABLE_CLASS_NAMES}
          selectionMode="single"
          onRowAction={(key) => onSelectPlan(Number(key))}
        >
          <TableHeader columns={visibleColumns}>
            {(col) => (
              <TableColumn key={col.key} className={responsiveClass(col.key)}>
                {col.label === "#" ? "#" : col.label}
              </TableColumn>
            )}
          </TableHeader>
          <TableBody items={filtered}>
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
                      { showStatusInline: isCol("status"), showPriorityInline: isCol("priority") },
                    )}
                  </TableCell>
                )}
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {!isMine && (
        <LoadMoreButton
          page={restQuery.data}
          isLoading={isFetching}
          onClick={() =>
            restQuery.data?.next_cursor && setCursor(restQuery.data.next_cursor)
          }
        />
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
              <Chip size="sm" variant="flat" color={STATUS_COLOR[p.status]}>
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
        <Chip size="sm" variant="flat" color={STATUS_COLOR[p.status]}>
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
  }
}

function LoadMoreButton({
  page, isLoading, onClick,
}: {
  page: PlansPage | undefined;
  isLoading: boolean;
  onClick: () => void;
}) {
  if (!page || !page.next_cursor) return null;
  return (
    <div className="flex justify-center pt-2">
      <Button
        size="sm"
        variant="flat"
        color="default"
        isLoading={isLoading}
        startContent={!isLoading && <ChevronDown size={14} />}
        onPress={onClick}
      >
        Cargar más
      </Button>
    </div>
  );
}
