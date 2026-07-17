import { Button } from "@heroui/button";
import { Card, CardBody } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Divider } from "@heroui/divider";
import { Skeleton } from "@heroui/skeleton";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { mcp } from "../../../api/managementClient";
import {
  PLAN_PENDING_KIND_LABELS, PLAN_PRIORITY_LABELS,
} from "../../../api/labels";
import type {
  PlanKind, PlanPendingKind, PlanPriority,
  PlanScopeSummaryResponse, ScopeType,
} from "../../../api/types";
import { PLAN_PENDING_KIND_VALUES } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import type { PlansFilters } from "../types/filters";
import { filtersToSummaryParams } from "../utils/serializeFilters";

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

// Colores por categoría UX del paso pendiente. Alineado con
// `PLAN_PENDING_KIND_COLOR` de labels.ts pero acá van como clases Tailwind
// para el mismo tratamiento visual que PRIORITY_DOT_CLASS.
const PENDING_KIND_DOT_CLASS: Record<PlanPendingKind, string> = {
  question: "bg-primary",
  approval: "bg-warning",
  attention: "bg-danger",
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
  /** Opcional: BE nuevo publica `awaiting_human` + `awaiting_by_kind`.
   *  Backends viejos no traen los campos y estos quedan undefined
   *  (celda "Pend." vacía sin crash). */
  awaitingHuman?: number;
  awaitingByKind?: Record<PlanPendingKind, number>;
}

function scopeTypeShort(scopeType: string): string {
  return SCOPE_TYPE_SHORT[scopeType] ?? scopeType;
}

function mapRowsToAggregates(
  rows: PlanScopeSummaryResponse["results"],
): ScopeAggregate[] {
  const arr: ScopeAggregate[] = rows.map((r) => ({
    key: `${r.scope_type}:${r.scope_id}`,
    scopeType: r.scope_type,
    scopeId: r.scope_id,
    total: r.total,
    byPriority: r.by_priority,
    noPriorityCount: r.no_priority,
    openCount: r.open,
    finalizedCount: r.finalized,
    awaitingHuman: r.awaiting_human,
    awaitingByKind: r.awaiting_by_kind,
  }));
  // Más items primero — así los scopes con más carga quedan arriba. El
  // endpoint no garantiza orden; se ordena client-side sobre `results`.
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
  /** Contenido opcional en la fila del header (a la derecha del label
   *  "Resumen por scope", antes del chip de totales). Se usa para slotear
   *  la barra de búsqueda / filtros compact de la página. El header se
   *  renderiza SIEMPRE — aún sin scopes ni durante loading — para que el
   *  slot no desaparezca del layout. */
  rightSlot?: React.ReactNode;
}

/** Card con tabla de resumen agregado por scope-slug. Fetch aparte del
 *  listado principal contra `GET /plans/summary_by_scope` (FR #1548):
 *  el BE agrega server-side con `GROUP BY (scope_type, scope_id)` y
 *  aplica los mismos filtros que `GET /plans` + `kind_in`. `staleTime
 *  60s` para no acoplarse al paginado de la tabla. Renderiza todos los
 *  scopes al mismo tiempo (una fila por scope). Ordenados por total desc. */
export function PlansSummaryTable({
  filters, kinds, unitLabel, cacheNamespace, rightSlot,
}: PlansSummaryTableProps) {
  const kindsKey = kinds.join(",");
  const { data, isLoading, error } = useQuery({
    queryKey: [
      "getPlansSummaryByScope",
      cacheNamespace,
      kindsKey,
      JSON.stringify({
        status: filters.status,
        priority: filters.priority,
        scope_type: filters.scope_type,
        scope_id: filters.scope_id,
        team_role_slug: filters.team_role_slug,
        assignee_email: filters.assignee_email,
        created_by_email: filters.created_by_email,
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
      const params = filtersToSummaryParams(filters, { kindsOverride: kinds });
      const { data } = await mcp.get<PlanScopeSummaryResponse>(
        "/api/management/plans/summary_by_scope",
        { params },
      );
      return data;
    },
    staleTime: 60_000,
  });

  const scopes = useMemo<ScopeAggregate[]>(
    () => mapRowsToAggregates(data?.results ?? []),
    [data?.results],
  );

  const totalItems = data?.total ?? 0;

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

  const hasScopes = scopes.length > 0;
  const activeType = groups.some((g) => g.type === view.tab)
    ? view.tab
    : (groups[0]?.type ?? "");
  const activeItems = groups.find((g) => g.type === activeType)?.items ?? [];
  const pageCount = Math.max(1, Math.ceil(activeItems.length / PAGE_SIZE));
  const page = Math.min(view.page, pageCount - 1);
  const pageItems = activeItems.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);

  // Header + rightSlot se muestran SIEMPRE (aún sin scopes o durante loading)
  // así el slot de filtros no desaparece del layout. El body es el que
  // varía según estado.
  const headerLeft = hasScopes ? (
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
  ) : (
    <span className="text-[11px] font-semibold uppercase tracking-wide text-default-400">
      Resumen por scope
    </span>
  );

  return (
    <Card shadow="sm">
      <CardBody className="p-2 flex flex-col gap-1.5">
        <header className="flex items-center gap-3 px-1 flex-shrink-0 flex-wrap">
          {headerLeft}
          {rightSlot && (
            <div className="flex-1 min-w-0 flex justify-end">{rightSlot}</div>
          )}
          {rightSlot && hasScopes && (
            <Divider
              orientation="vertical"
              className="h-6 flex-shrink-0 bg-divider"
            />
          )}
          {hasScopes && (
            <div className="flex-shrink-0">
              <Chip size="sm" variant="flat" color="primary">
                {totalItems} {unitLabel}
              </Chip>
            </div>
          )}
        </header>

        {isLoading && !data && (
          <Skeleton className="rounded-lg">
            <div className="h-24" />
          </Skeleton>
        )}
        {error && <ApiErrorMessage error={error} />}

        {hasScopes && view.open && (
        <div>
          <table className="w-full table-fixed text-xs">
            <colgroup>
              <col className="w-1/5" />
              <col className="w-[15%]" />
              <col className="w-1/4" />
              <col className="w-1/5" />
              <col className="w-1/5" />
            </colgroup>
            <thead>
              <tr className="text-[10px] uppercase tracking-wide text-default-400">
                <th className="text-left font-medium py-1 pl-1 pr-2">Scope</th>
                <th className="text-right font-medium py-1 pl-2 pr-4">Tot</th>
                <th className="text-left font-medium py-1 pl-4 pr-2">Prioridad</th>
                <th className="text-right font-medium py-1 pl-2 pr-1">
                  <AppTooltip variant="action" title="Abiertos / Finalizados">
                    <span>Abr / Fin</span>
                  </AppTooltip>
                </th>
                <th className="text-left font-medium py-1 pl-3 pr-1">
                  <AppTooltip
                    variant="action"
                    title="Acciones humanas pendientes por categoría"
                  >
                    <span>Pend.</span>
                  </AppTooltip>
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
                  <td colSpan={5} />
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
  const hasAwaiting = (agg.awaitingHuman ?? 0) > 0;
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
      <td className="py-0.5 pl-2 pr-4 text-right tabular-nums text-foreground">
        {agg.total}
      </td>
      <td className="py-0.5 pl-4 pr-2">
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
      <td className="py-0.5 pl-3 pr-1">
        {hasAwaiting ? (
          <div className="flex items-center gap-1.5 flex-nowrap overflow-hidden">
            {PLAN_PENDING_KIND_VALUES.map((k) => {
              const count = agg.awaitingByKind?.[k] ?? 0;
              if (count === 0) return null;
              return (
                <KindDot
                  key={k}
                  kind={k}
                  count={count}
                  label={PLAN_PENDING_KIND_LABELS[k]}
                />
              );
            })}
          </div>
        ) : null}
      </td>
    </tr>
  );
}

function PriorityDot({
  priority, count, label,
}: { priority: PlanPriority | "none"; count: number; label: string }) {
  return (
    <AppTooltip variant="action" title={`${label}: ${count}`}>
      <span className="inline-flex items-center gap-1">
        <span
          className={
            "inline-block w-1.5 h-1.5 rounded-full flex-shrink-0 "
            + PRIORITY_DOT_CLASS[priority]
          }
        />
        <span className="text-xs tabular-nums text-default-600">{count}</span>
      </span>
    </AppTooltip>
  );
}

function KindDot({
  kind, count, label,
}: { kind: PlanPendingKind; count: number; label: string }) {
  return (
    <AppTooltip variant="action" title={`${label}: ${count}`}>
      <span className="inline-flex items-center gap-1">
        <span
          className={
            "inline-block w-1.5 h-1.5 rounded-full flex-shrink-0 "
            + PENDING_KIND_DOT_CLASS[kind]
          }
        />
        <span className="text-xs tabular-nums text-default-600">{count}</span>
      </span>
    </AppTooltip>
  );
}
