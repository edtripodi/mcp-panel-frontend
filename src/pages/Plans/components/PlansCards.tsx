import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { useMemo } from "react";
import {
  PLAN_KIND_LABELS, PLAN_PENDING_KIND_COLOR,
  PLAN_PIPELINE_AWAITING_LABELS, PLAN_PRIORITY_LABELS,
  PLAN_STATUS_LABELS,
} from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type {
  LocalDev, PlanKind, PlanLite, PlanPipelineState,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { Pagination } from "../../../components/Pagination";
import { usePlansList } from "../hooks/usePlansList";
import type { PlansFilters } from "../types/filters";
import { assigneeLabel } from "../utils/assigneeLabel";
import { formatDeadline } from "../utils/formatDeadline";
import {
  KIND_COLOR, PRIORITY_COLOR, statusChipProps,
} from "../utils/planChipColors";

export interface PlansCardsProps {
  filters: PlansFilters;
  onSelectPlan: (planId: number) => void;
  /** Mismo shape que `PlansTable.kindsOverride`. */
  kindsOverride?: PlanKind[];
  /** Callback opcional para el chip de pipeline con acción humana pendiente.
   *  Cuando se provee, el chip pasa a ser un atajo accionable al modal del
   *  plan pre-abierto en la tab Feature-flow. */
  onOpenFlow?: (planId: number, pipeline: PlanPipelineState) => void;
}

/** Vista "cards" del listado de plans. Compact: fila 1 (id + título), fila 2
 *  (body_preview del BE si viene — hidden hasta FR MCP #1888), fila 3 (chips
 *  + metadata + pipeline). Grid 1/2/3 col (sm/lg/xl). Grouping (`groupBy` en
 *  PlansTable) NO se soporta acá — cards son siempre flat. */
export function PlansCards({
  filters, onSelectPlan, kindsOverride, onOpenFlow,
}: PlansCardsProps) {
  const {
    items, isLoading, isFetching, error, page, setPage,
    restTotal, restTotalPages, isMine, isMineUrgent, isMineOverdue,
  } = usePlansList({ filters, kindsOverride });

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

  if (isLoading && items.length === 0) {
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
  if (items.length === 0) {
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

  return (
    <div className="flex flex-col h-full gap-2">
      <div className="flex items-center justify-between gap-2 flex-wrap flex-shrink-0">
        <p className="text-xs text-default-500">
          {isMine ? (
            <>
              {items.length} plan{items.length === 1 ? "" : "s"}
              {isMineUrgent && <> · deadline en ≤7d + priority high/critical</>}
              {isMineOverdue && <> · vencidos (deadline pasado)</>}
            </>
          ) : (
            <>
              {items.length} de {restTotal}
              {restTotalPages > 1 && <> · pág. {page} de {restTotalPages}</>}
            </>
          )}
        </p>
      </div>
      <div className="flex-1 min-h-0 overflow-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
          {items.map((p) => (
            <PlanCard
              key={p.id}
              plan={p}
              devsById={devsById}
              onSelect={onSelectPlan}
              onOpenFlow={onOpenFlow}
            />
          ))}
        </div>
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

function PlanCard({
  plan, devsById, onSelect, onOpenFlow,
}: {
  plan: PlanLite;
  devsById: Map<number, LocalDev>;
  onSelect: (id: number) => void;
  onOpenFlow?: (planId: number, pipeline: PlanPipelineState) => void;
}) {
  const assignee = assigneeLabel(plan, devsById);
  const preview = plan.body_preview?.trim();

  // Densidad media: fila 1 = id + chips estado; fila 2 = título (line-clamp-2);
  // fila 3 = body_preview del BE (line-clamp-3, oculta cuando es null);
  // fila 4 = assignee · deadline · pipeline.
  //
  // Usamos <div role="button"> en vez de <button> porque el chip de pipeline
  // interno también es interactivo — anidar buttons es inválido en HTML.
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(plan.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(plan.id);
        }
      }}
      className={
        "flex flex-col gap-2.5 text-left cursor-pointer "
        + "border border-divider rounded-md p-4 "
        + "hover:bg-default-100 focus-visible:outline-none "
        + "focus-visible:ring-2 focus-visible:ring-primary "
        + "transition-colors"
      }
      aria-label={`Abrir plan #${plan.id}: ${plan.title}`}
    >
      <div className="flex items-center gap-2 flex-wrap">
        <code className="text-xs text-default-600">#{plan.id}</code>
        <Chip size="sm" variant="flat" color={KIND_COLOR[plan.kind]}>
          {PLAN_KIND_LABELS[plan.kind] ?? plan.kind}
        </Chip>
        <Chip size="sm" {...statusChipProps(plan.status)}>
          {PLAN_STATUS_LABELS[plan.status] ?? plan.status}
        </Chip>
        {plan.priority && (
          <Chip
            size="sm"
            variant={plan.priority === "critical" || plan.priority === "high"
              ? "flat" : "bordered"}
            color={PRIORITY_COLOR[plan.priority]}
          >
            {PLAN_PRIORITY_LABELS[plan.priority]}
          </Chip>
        )}
        {plan.overdue && (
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
      <p className="text-sm font-medium text-foreground line-clamp-2 break-words">
        {plan.title}
      </p>
      {preview && (
        <p className="text-xs text-default-500 line-clamp-3 break-words">
          {preview}
        </p>
      )}
      <div className="flex items-center gap-2 flex-wrap mt-auto text-xs">
        {assignee && (
          <span className={
            assignee.isSelf
              ? "text-primary font-medium"
              : "text-default-600"
          }>
            {assignee.label}
            {assignee.isSelf && " (vos)"}
          </span>
        )}
        <span className={
          plan.overdue
            ? "text-danger font-medium"
            : "text-default-500"
        }>
          {formatDeadline(plan.deadline_at)}
        </span>
        {plan.pipeline && <PipelineCardChip
          plan={plan}
          onOpenFlow={onOpenFlow}
        />}
      </div>
    </div>
  );
}

function PipelineCardChip({
  plan, onOpenFlow,
}: {
  plan: PlanLite;
  onOpenFlow?: (planId: number, pipeline: PlanPipelineState) => void;
}) {
  const pl = plan.pipeline;
  if (!pl) return null;
  if (pl.awaiting && pl.pending_kind) {
    const label = PLAN_PIPELINE_AWAITING_LABELS[pl.awaiting];
    const tooltipContent =
      `Job #${pl.job_id} · ${pl.job_status}`
      + (pl.stage ? ` · stage ${pl.stage}` : "")
      + (onOpenFlow ? " · click para resolver" : "");
    const chip = (
      <Chip
        size="sm"
        variant="flat"
        color={PLAN_PENDING_KIND_COLOR[pl.pending_kind]}
      >
        {label}
      </Chip>
    );
    if (onOpenFlow) {
      return (
        <AppTooltip variant="action" title={tooltipContent}>
          <span
            role="button"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              onOpenFlow(plan.id, pl);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();
                onOpenFlow(plan.id, pl);
              }
            }}
            aria-label={`Resolver ${label} de #${plan.id}`}
            className="cursor-pointer"
          >
            {chip}
          </span>
        </AppTooltip>
      );
    }
    return (
      <AppTooltip variant="action" title={tooltipContent}>
        {chip}
      </AppTooltip>
    );
  }
  return (
    <AppTooltip
      variant="action"
      title={
        `Job #${pl.job_id} · ${pl.job_status}`
        + (pl.stage ? ` · stage ${pl.stage}` : "")
      }
    >
      <span className="text-default-400 text-xs">Pipeline corriendo</span>
    </AppTooltip>
  );
}
