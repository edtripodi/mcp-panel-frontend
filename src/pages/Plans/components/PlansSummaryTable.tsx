import { Button } from "@heroui/button";
import { Card, CardBody } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Skeleton } from "@heroui/skeleton";
import { Tooltip } from "@heroui/tooltip";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { mcp } from "../../../api/managementClient";
import { PLAN_PRIORITY_LABELS } from "../../../api/labels";
import type {
  PlanKind, PlanLite, PlanPriority, ScopeType,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { FINALIZED_STATUSES, type PlansFilters } from "../types/filters";
import { normalizePlansResponse } from "../utils/normalizePlansResponse";
import { filtersToServerParams } from "../utils/serializeFilters";

// Cap del BE. Aggregación 100% client-side sobre el dump. Si el volumen
// crece por encima del cap, los counts quedan cortos — en ese punto se
// pide al BE un endpoint de agregación por scope. Por ahora el catálogo
// del MCP lo hace innecesario para FR/directivas/bugs; en /plans (que ya
// supera los 200) el warning inline explicita el truncamiento.
const DUMP_PAGE_SIZE = 200;

// Máx filas visibles por página del carousel. Con más scopes en una tab,
// se pagina con flechas en lugar de scrollear.
const PAGE_SIZE = 5;

// Orden canónico de las tabs por scope_type. Solo se renderiza una tab si
// el tipo tiene items en el dump (tabs dinámicas). Tipos desconocidos van
// al final en el orden que aparezcan.
const SCOPE_TAB_ORDER: string[] = ["service", "frontend_project", "cross", "global"];

const PRIORITY_ORDER: PlanPriority[] = ["critical", "high", "med", "low"];

// Abreviaturas para el diseño compacto (badge de scope y labels de tab):
// no hay espacio para "Servicio (backend)" completo.
const SCOPE_TYPE_SHORT: Record<string, string> = {
  service: "BE",
  frontend_project: "FE",
  cross: "Cross",
  global: "Global",
};

// Dot pequeño (1.5x1.5 tw) que reemplaza los chips grandes de prioridad.
// Mantiene el color semántico HeroUI (danger/warning/etc.) pero ocupa
// mucho menos espacio horizontal.
const PRIORITY_DOT_CLASS: Record<PlanPriority | "none", string> = {
  critical: "bg-danger",
  high: "bg-warning",
  med: "bg-primary",
  low: "bg-default-400",
  none: "bg-default-300",
};

interface ScopeGroup {
  type: string;
  items: ScopeAggregate[];
}

interface ScopeAggregate {
  key: string;
  scopeType: ScopeType | string;
  scopeId: string;
  total: number;
  byPriority: Record<PlanPriority, number>;
  noPriorityCount: number;
  openCount: number;
  finalizedCount: number;
}

function scopeTypeShort(scopeType: string): string {
  return SCOPE_TYPE_SHORT[scopeType] ?? scopeType;
}

function aggregateByScope(items: PlanLite[]): ScopeAggregate[] {
  const buckets = new Map<string, ScopeAggregate>();
  for (const p of items) {
    const key = `${p.scope_type}:${p.scope_id}`;
    let agg = buckets.get(key);
    if (!agg) {
      agg = {
        key,
        scopeType: p.scope_type,
        scopeId: p.scope_id,
        total: 0,
        byPriority: { critical: 0, high: 0, med: 0, low: 0 },
        noPriorityCount: 0,
        openCount: 0,
        finalizedCount: 0,
      };
      buckets.set(key, agg);
    }
    agg.total++;
    if (p.priority) agg.byPriority[p.priority]++;
    else agg.noPriorityCount++;
    if (FINALIZED_STATUSES.has(p.status)) agg.finalizedCount++;
    else agg.openCount++;
  }
  const arr = Array.from(buckets.values());
  // Más items primero — así los scopes con más carga quedan arriba.
  arr.sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    return a.scopeId.localeCompare(b.scopeId);
  });
  return arr;
}

export interface PlansSummaryTableProps {
  /** Filtros server-side actuales. Se aplican al dump para que el resumen
   *  refleje lo que el user está viendo. */
  filters: PlansFilters;
  /** Kinds que acota el resumen (equivalente al `kindsOverride` del
   *  `PlansTable`). Ej: `['bug']` en /bugs, `['plan','task']` en /plans. */
  kinds: PlanKind[];
  /** Label plural del tipo (ej. "Bugs", "FR", "Plans", "Directivas"). */
  unitLabel: string;
  /** Namespace del queryKey — permite que las 4 secciones (plans/bugs/
   *  directives/feature-requests) mantengan caches independientes en
   *  TanStack Query aunque los filtros coincidan. */
  cacheNamespace: string;
}

/** Card con tabla de resumen agregado por scope-slug. Fetch aparte del
 *  listado principal (`kind_in=<kinds>&page_size=200`) con `staleTime 60s`
 *  para no acoplarse al paginado de la tabla. Renderiza todos los scopes
 *  al mismo tiempo (una fila por scope: prioridades arriba, estados en
 *  la línea siguiente). Ordenados por total desc. */
export function PlansSummaryTable({
  filters, kinds, unitLabel, cacheNamespace,
}: PlansSummaryTableProps) {
  const kindsKey = kinds.join(",");
  const { data, isLoading, error } = useQuery({
    queryKey: [
      "getPlansSummaryDump",
      cacheNamespace,
      kindsKey,
      JSON.stringify({
        status: filters.status,
        priority: filters.priority,
        scope_type: filters.scope_type,
        scope_id: filters.scope_id,
        team_role_slug: filters.team_role_slug,
        assignee_email: filters.assignee_email,
        mine_only: filters.mine_only,
        only_top_level: filters.only_top_level,
        sprint_id: filters.sprint_id,
        parent_plan_id: filters.parent_plan_id,
        include_subplans: filters.include_subplans,
        created_since: filters.created_since,
        created_until: filters.created_until,
        deadline_since: filters.deadline_since,
        deadline_until: filters.deadline_until,
      }),
    ],
    queryFn: async () => {
      const params = filtersToServerParams(filters, {
        page: 1,
        page_size: DUMP_PAGE_SIZE,
        kindsOverride: kinds,
      });
      const raw = (await mcp.get("/api/management/plans", { params })).data;
      return normalizePlansResponse(raw);
    },
    staleTime: 60_000,
  });

  const scopes = useMemo<ScopeAggregate[]>(
    () => aggregateByScope(data?.items ?? []),
    [data?.items],
  );

  const totalItems = useMemo(
    () => scopes.reduce((acc, s) => acc + s.total, 0),
    [scopes],
  );

  // Agrupa los scopes por scope_type para separarlos en tabs (FE/BE/…).
  // `scopes` ya viene ordenado por total desc, así que cada grupo hereda ese
  // orden.
  const groups = useMemo<ScopeGroup[]>(() => {
    const byType = new Map<string, ScopeAggregate[]>();
    for (const s of scopes) {
      const arr = byType.get(s.scopeType);
      if (arr) arr.push(s);
      else byType.set(s.scopeType, [s]);
    }
    const ordered = SCOPE_TAB_ORDER.filter((t) => byType.has(t));
    const extras = Array.from(byType.keys()).filter(
      (t) => !SCOPE_TAB_ORDER.includes(t),
    );
    return [...ordered, ...extras].map((type) => ({
      type,
      items: byType.get(type) ?? [],
    }));
  }, [scopes]);

  // Abierto/cerrado del accordion + tab activa + página del carousel en un
  // único state (regla de estado unificado). `tab: ""` = todavía sin
  // elección → cae al primer grupo.
  const [view, setView] = useState<{ open: boolean; tab: string; page: number }>({
    open: false, tab: "", page: 0,
  });

  if (isLoading && !data) {
    return (
      <Skeleton className="rounded-lg">
        <div className="h-32" />
      </Skeleton>
    );
  }
  if (error) return <ApiErrorMessage error={error} />;
  if (scopes.length === 0) return null;

  const truncated = (data?.total ?? 0) > DUMP_PAGE_SIZE;

  const activeType = groups.some((g) => g.type === view.tab)
    ? view.tab
    : (groups[0]?.type ?? "");
  const activeItems = groups.find((g) => g.type === activeType)?.items ?? [];
  const pageCount = Math.max(1, Math.ceil(activeItems.length / PAGE_SIZE));
  const page = Math.min(view.page, pageCount - 1);
  const pageItems = activeItems.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);

  return (
    <Card shadow="sm">
      <CardBody className="p-2 flex flex-col gap-1.5">
        <header className="flex items-center justify-between gap-2 px-1 flex-shrink-0">
          <button
            type="button"
            onClick={() => setView((v) => ({ ...v, open: !v.open }))}
            aria-expanded={view.open}
            className="flex items-center gap-1.5 min-w-0 group"
          >
            <ChevronDown
              className={
                "w-3.5 h-3.5 text-default-400 transition-transform "
                + (view.open ? "" : "-rotate-90")
              }
            />
            <span className="text-[11px] font-semibold uppercase tracking-wide text-default-500 group-hover:text-default-600">
              Resumen por scope
            </span>
          </button>
          <div className="flex items-center gap-2 min-w-0">
            {truncated && (
              <span
                className="text-[10px] text-warning-600 truncate hidden sm:inline"
                title={`Primeros ${DUMP_PAGE_SIZE} items; hay más en el catálogo.`}
              >
                Primeros {DUMP_PAGE_SIZE} items; hay más en el catálogo.
              </span>
            )}
            <div className="flex-shrink-0">
              <Chip size="sm" variant="flat" color="primary">
                {totalItems} {unitLabel}
              </Chip>
            </div>
          </div>
        </header>

        {view.open && (
        <div>
          <table className="w-full table-fixed text-xs">
            <colgroup>
              <col className="w-[42%]" />
              <col className="w-[12%]" />
              <col className="w-[32%]" />
              <col className="w-[14%]" />
            </colgroup>
            <thead>
              <tr className="text-[10px] uppercase tracking-wide text-default-400">
                <th className="text-left font-medium py-1 pl-1 pr-2">Scope</th>
                <th className="text-right font-medium py-1 px-2">Tot</th>
                <th className="text-left font-medium py-1 px-2">Prioridad</th>
                <th className="text-right font-medium py-1 pl-2 pr-1">
                  <Tooltip content="Abiertos / Finalizados" size="sm">
                    <span>Abr / Fin</span>
                  </Tooltip>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {pageItems.map((agg) => (
                <ScopeRow key={agg.key} agg={agg} />
              ))}
              {/* Relleno hasta PAGE_SIZE: la tabla siempre reserva 5 filas
                  para que el layout de la página no salte entre páginas del
                  carousel ni entre tabs con distinta cantidad de scopes. */}
              {Array.from({ length: PAGE_SIZE - pageItems.length }).map((_, i) => (
                <tr key={`empty-${i}`} className="h-7" aria-hidden>
                  <td colSpan={4} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}

        {view.open && (groups.length > 1 || pageCount > 1) && (
          <footer className="flex items-center justify-between gap-2 px-1 flex-shrink-0">
            {groups.length > 1 ? (
              <div
                role="tablist"
                aria-label="Agrupar por tipo de scope"
                className="inline-flex items-center gap-0.5 rounded-md bg-default-100 p-0.5"
              >
                {groups.map((g) => {
                  const active = g.type === activeType;
                  return (
                    <button
                      key={g.type}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setView((v) => ({ ...v, tab: g.type, page: 0 }))}
                      className={
                        "flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] "
                        + "font-semibold uppercase tracking-wide transition-colors "
                        + (active
                          ? "bg-content1 text-foreground shadow-sm"
                          : "text-default-500 hover:text-default-700")
                      }
                    >
                      {scopeTypeShort(g.type)}
                      <span className="tabular-nums font-normal text-default-400">
                        {g.items.length}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <span />
            )}

            {pageCount > 1 && (
              <div className="flex items-center gap-1 flex-shrink-0">
                <Button
                  isIconOnly
                  size="sm"
                  variant="light"
                  aria-label="Página anterior"
                  isDisabled={page === 0}
                  onPress={() => setView((v) => ({ ...v, page: Math.max(0, page - 1) }))}
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <span className="text-[11px] tabular-nums text-default-500">
                  {page + 1} / {pageCount}
                </span>
                <Button
                  isIconOnly
                  size="sm"
                  variant="light"
                  aria-label="Página siguiente"
                  isDisabled={page >= pageCount - 1}
                  onPress={() => setView((v) => ({ ...v, page: Math.min(pageCount - 1, page + 1) }))}
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            )}
          </footer>
        )}
      </CardBody>
    </Card>
  );
}

function ScopeRow({ agg }: { agg: ScopeAggregate }) {
  const scopeLabel = agg.scopeType === "global" ? "*" : agg.scopeId;
  return (
    <tr className="h-7 hover:bg-default-50 transition-colors">
      <td className="py-0.5 pl-1 pr-2 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={
              "inline-flex items-center justify-center px-1 py-[1px] rounded "
              + "text-[9px] font-semibold uppercase bg-default-100 "
              + "text-default-600 tabular-nums flex-shrink-0"
            }
          >
            {scopeTypeShort(agg.scopeType)}
          </span>
          <code className="text-xs text-foreground truncate">{scopeLabel}</code>
        </div>
      </td>
      <td className="py-0.5 px-2 text-right tabular-nums text-foreground">
        {agg.total}
      </td>
      <td className="py-0.5 px-2">
        <div className="flex items-center gap-1.5 flex-nowrap overflow-hidden">
          {PRIORITY_ORDER.map((p) => {
            const count = agg.byPriority[p];
            if (count === 0) return null;
            return (
              <PriorityDot
                key={p}
                priority={p}
                count={count}
                label={PLAN_PRIORITY_LABELS[p]}
              />
            );
          })}
          {agg.noPriorityCount > 0 && (
            <PriorityDot
              priority="none"
              count={agg.noPriorityCount}
              label="Sin prioridad"
            />
          )}
        </div>
      </td>
      <td className="py-0.5 pl-2 pr-1 text-right whitespace-nowrap text-xs tabular-nums">
        <span className="text-secondary-600">{agg.openCount}</span>
        <span className="text-default-300 mx-1">/</span>
        <span className="text-success-600">{agg.finalizedCount}</span>
      </td>
    </tr>
  );
}

function PriorityDot({
  priority, count, label,
}: { priority: PlanPriority | "none"; count: number; label: string }) {
  return (
    <Tooltip content={`${label}: ${count}`} size="sm">
      <span className="inline-flex items-center gap-1">
        <span
          className={
            "inline-block w-1.5 h-1.5 rounded-full flex-shrink-0 "
            + PRIORITY_DOT_CLASS[priority]
          }
        />
        <span className="text-xs tabular-nums text-default-600">{count}</span>
      </span>
    </Tooltip>
  );
}
