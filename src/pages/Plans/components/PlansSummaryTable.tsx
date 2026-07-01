import { Card, CardBody } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Skeleton } from "@heroui/skeleton";
import { Tooltip } from "@heroui/tooltip";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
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

const PRIORITY_ORDER: PlanPriority[] = ["critical", "high", "med", "low"];

// Abreviaturas para el diseño compacto: la tabla vive en 1/3 del ancho del
// card padre y no hay espacio para "Servicio (backend)" completo.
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

  return (
    <Card shadow="sm">
      <CardBody className="p-2 flex flex-col gap-1.5">
        <header className="flex items-center justify-between gap-2 px-1 flex-shrink-0">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-default-500">
            Resumen por scope
          </span>
          <Chip size="sm" variant="flat" color="primary">
            {totalItems} {unitLabel}
          </Chip>
        </header>

        <div className="max-h-56 overflow-auto">
          <table className="w-full text-xs">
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
              {scopes.map((agg) => (
                <ScopeRow key={agg.key} agg={agg} />
              ))}
            </tbody>
          </table>
        </div>

        {truncated && (
          <p className="text-[10px] text-warning-600 flex-shrink-0 px-1">
            Primeros {DUMP_PAGE_SIZE} items; hay más en el catálogo.
          </p>
        )}
      </CardBody>
    </Card>
  );
}

function ScopeRow({ agg }: { agg: ScopeAggregate }) {
  const scopeLabel = agg.scopeType === "global" ? "*" : agg.scopeId;
  return (
    <tr className="hover:bg-default-50 transition-colors">
      <td className="py-1.5 pl-1 pr-2 min-w-0">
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
      <td className="py-1.5 px-2 text-right tabular-nums text-foreground">
        {agg.total}
      </td>
      <td className="py-1.5 px-2">
        <div className="flex items-center gap-2 flex-wrap">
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
      <td className="py-1.5 pl-2 pr-1 text-right whitespace-nowrap text-xs tabular-nums">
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
