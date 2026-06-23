import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { Tooltip } from "@heroui/tooltip";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ChevronDown } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { mcp } from "../../../api/managementClient";
import {
  PLAN_KIND_LABELS, PLAN_PRIORITY_LABELS, PLAN_STATUS_LABELS,
} from "../../../api/labels";
import type { LocalDev, PlanKind, PlanLite, PlanPriority } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { FINALIZED_STATUSES, type PlansFilters } from "../types/filters";
import { assigneeLabel } from "../utils/assigneeLabel";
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

export interface PlansTableProps {
  filters: PlansFilters;
  onSelectPlan: (planId: number) => void;
  /** Override del set de kinds enviado al server. Reemplaza `filters.kinds`
   *  en el query param `kind_in`. Pensado para forzar el alcance a nivel
   *  de página (BugsPage: `['bug']`) o por view (PlansPage excluye 'bug'
   *  en active/mine_*). Si es `undefined` se usan `filters.kinds`. */
  kindsOverride?: PlanKind[];
}

export function PlansTable({
  filters, onSelectPlan, kindsOverride,
}: PlansTableProps) {
  const isMineUrgent = filters.view === "mine_urgent";
  const isMineOverdue = filters.view === "mine_overdue";
  const isMine = isMineUrgent || isMineOverdue;

  // Cursor pagination ephemeral — solo en active/finalized. Los views mis-*
  // piden un set único de MINE_LIMIT items y filtran/ordenan client-side.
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

  // Acumulación de páginas: solo para REST. Los views mis-* reemplazan
  // el set completo (no hay pagination).
  useEffect(() => {
    if (isMine) {
      setAccumulated(mineQuery.data ?? []);
      return;
    }
    if (!restQuery.data) return;
    setAccumulated((prev) => {
      if (cursor === undefined) return restQuery.data.items;
      // Anti-doble-append: chequeamos que el último id sea distinto.
      const prevLastId = prev[prev.length - 1]?.id;
      const incomingFirstId = restQuery.data.items[0]?.id;
      if (prev.length > 0 && prevLastId === incomingFirstId) return prev;
      return [...prev, ...restQuery.data.items];
    });
  }, [restQuery.data, mineQuery.data, cursor, isMine]);

  // Filtros client-side por view:
  //  - active/finalized: split por status.
  //  - mine_urgent: subset de próximos a vencer + priority alta.
  //  - mine_overdue: subset vencido.
  //  - `q`: búsqueda por título (CLAUDE.md regla 23: autorizado).
  const filtered = useMemo(() => {
    let arr = accumulated;
    if (filters.view === "active") {
      arr = arr.filter((p) => !FINALIZED_STATUSES.has(p.status));
    } else if (filters.view === "finalized") {
      arr = arr.filter((p) => FINALIZED_STATUSES.has(p.status));
    } else if (filters.view === "mine_urgent") {
      arr = filterUrgent(arr);
    } else if (filters.view === "mine_overdue") {
      arr = filterOverdueMine(arr);
    }
    const q = filters.q.trim().toLowerCase();
    if (q) {
      arr = arr.filter((p) => p.title?.toLowerCase().includes(q));
    }
    return arr;
  }, [accumulated, filters.q, filters.view]);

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

  return (
    <div className="space-y-2">
      <p className="text-xs text-default-500">
        {filtered.length} plan{filtered.length === 1 ? "" : "s"}
        {isMineUrgent && <> · deadline en ≤7d + priority high/critical</>}
        {isMineOverdue && <> · vencidos (deadline pasado)</>}
        {filters.q && accumulated.length !== filtered.length && (
          <> · filtrado client-side de {accumulated.length}</>
        )}
      </p>
      <div className="overflow-x-auto">
        <Table
          aria-label="Plans"
          removeWrapper
          classNames={PLANS_TABLE_CLASS_NAMES}
          selectionMode="single"
          onRowAction={(key) => onSelectPlan(Number(key))}
        >
          <TableHeader>
            <TableColumn>#</TableColumn>
            <TableColumn>Tipo</TableColumn>
            <TableColumn>Título</TableColumn>
            <TableColumn className={HIDE_ON_SM}>Estado</TableColumn>
            <TableColumn className={HIDE_ON_MD}>Prio</TableColumn>
            <TableColumn className={HIDE_ON_MD}>Scope</TableColumn>
            <TableColumn className={HIDE_ON_SM}>Assignee</TableColumn>
            <TableColumn className={HIDE_ON_MD}>Deadline</TableColumn>
          </TableHeader>
          <TableBody>
            {filtered.map((p) => (
              <TableRow key={p.id} className="cursor-pointer">
                <TableCell>
                  <code className="text-xs text-default-600">#{p.id}</code>
                </TableCell>
                <TableCell>
                  <Chip size="sm" variant="flat" color={KIND_COLOR[p.kind]}>
                    {PLAN_KIND_LABELS[p.kind] ?? p.kind}
                  </Chip>
                </TableCell>
                <TableCell>
                  <div className="flex flex-col">
                    <span className="text-sm">{p.title}</span>
                    {p.parent_plan_id && (
                      <span className="text-xs text-default-400">
                        sub-plan de #{p.parent_plan_id}
                      </span>
                    )}
                    <div className="flex md:hidden gap-1 mt-1">
                      <Chip size="sm" variant="flat" color={STATUS_COLOR[p.status]}>
                        {PLAN_STATUS_LABELS[p.status] ?? p.status}
                      </Chip>
                      {p.priority && (
                        <Chip
                          size="sm"
                          variant="bordered"
                          color={PRIORITY_COLOR[p.priority]}
                        >
                          {PLAN_PRIORITY_LABELS[p.priority]}
                        </Chip>
                      )}
                    </div>
                  </div>
                </TableCell>
                <TableCell className={HIDE_ON_SM}>
                  <Chip size="sm" variant="flat" color={STATUS_COLOR[p.status]}>
                    {PLAN_STATUS_LABELS[p.status] ?? p.status}
                  </Chip>
                </TableCell>
                <TableCell className={HIDE_ON_MD}>
                  {p.priority ? (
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
                  )}
                </TableCell>
                <TableCell className={HIDE_ON_MD}>
                  <Tooltip content={`${p.scope_type}:${p.scope_id}`}>
                    <code className="text-xs">
                      {p.scope_type === "global" ? "global" :
                        p.scope_type === "cross" ? `cross:${p.scope_id}` :
                        p.scope_id}
                    </code>
                  </Tooltip>
                </TableCell>
                <TableCell className={HIDE_ON_SM}>
                  {(() => {
                    const a = assigneeLabel(p, devsById);
                    if (!a) return <span className="text-default-400 text-xs">sin asignar</span>;
                    return (
                      <div className="flex items-center gap-1">
                        <span className="text-sm">{a.label}</span>
                        {a.isSelf && (
                          <Chip size="sm" variant="flat" color="primary">vos</Chip>
                        )}
                      </div>
                    );
                  })()}
                </TableCell>
                <TableCell className={HIDE_ON_MD}>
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
                </TableCell>
              </TableRow>
            ))}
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
