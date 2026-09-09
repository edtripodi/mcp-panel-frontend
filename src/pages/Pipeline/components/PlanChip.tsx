import { Chip } from "@heroui/chip";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Lightbulb } from "lucide-react";
import { mcp } from "../../../api/managementClient";
import { PLAN_KIND_LABELS } from "../../../api/labels";
import type { PlanFull, PlanKind } from "../../../api/types";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import type { ChartTooltipRow } from "../../../components/ChartTooltipCard";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import { KIND_COLOR } from "../../Plans/utils/planChipColors";
import { formatRelative } from "../../Sandbox/utils/formatRelative";

export interface PlanChipProps {
  planId: number;
  /** Handler para abrir el detalle del plan asociado. Sin él, el chip
   *  queda estático (informativo). */
  onOpen?: (planId: number) => void;
  /** Kind del plan si el caller ya lo conoce (ej. `job.plan_kind` del
   *  lite del pipeline, FR MCP #1865). Cuando se provee, el chip skippea
   *  el `getPlan` inicial — pero SIEMPRE fetchea si necesitamos el
   *  tooltip hover con detalle (post-#2180 Fase 9). */
  planKindHint?: PlanKind | null;
}

/** Chip compacto del plan de origen. Se monta en la fila de status del
 *  header de los JobDetail y en las filas de commit de la matriz BE de
 *  Infraestructura (`GitCell`), derivado de `linked_plan_ref` (FR #2163).
 *
 *  Comportamiento (post-Fase 9 #2180):
 *  - **Click** → `onOpen(planId)` (típicamente abre `PlansModal`).
 *  - **Hover** → tooltip enriquecido con kind + #id + title (header) +
 *    creator + created_at (relativo + absoluto) + assignee + scope.
 *  - Fetch única via `getPlan/{id}` (cache compartida con `JobPlanSummary`
 *    y `PlanDetail`). Siempre habilitado — el hover requiere data
 *    completa aunque venga `planKindHint`. */
export function PlanChip({ planId, onOpen, planKindHint }: PlanChipProps) {
  const { data: plan, isLoading } = useQuery({
    queryKey: ["getPlan", planId],
    queryFn: async () => (
      await mcp.get<PlanFull>(`/api/management/plans/${planId}`)
    ).data,
    staleTime: 60_000,
  });

  const effectiveKind = plan?.kind ?? planKindHint ?? null;
  const kindColor = effectiveKind ? KIND_COLOR[effectiveKind] : "default";
  const kindLabel = effectiveKind
    ? (PLAN_KIND_LABELS[effectiveKind] ?? effectiveKind)
    : "plan";

  const tooltipTitle = plan
    ? `${kindLabel} #${planId}`
    : `${kindLabel} #${planId}`;
  const tooltipSubtitle = plan?.title ?? undefined;
  const tooltipRows: ChartTooltipRow[] = plan
    ? [
        {
          label: "Creador",
          value: plan.author?.name ?? `dev#${plan.author_dev_id}`,
        },
        {
          label: "Cuándo",
          value: `hace ${formatRelative(plan.created_at)}`,
        },
        {
          label: "Asignado",
          value: plan.assignee?.name ?? "sin asignar",
        },
        {
          label: "Scope",
          value: `${plan.scope_type}:${plan.scope_id}`,
        },
      ]
    : [];
  const tooltipFooter = plan
    ? `Creado ${formatDateTime(plan.created_at)}${onOpen ? " · Click para abrir" : ""}`
    : isLoading
      ? "Cargando detalles…"
      : undefined;

  const chip = (
    <Chip
      size="sm"
      variant="flat"
      color={kindColor}
      startContent={<Lightbulb size={12} />}
      endContent={onOpen ? <ExternalLink size={10} /> : undefined}
    >
      {kindLabel} #{planId}
    </Chip>
  );

  const wrapped = onOpen ? (
    <button
      type="button"
      onClick={() => onOpen(planId)}
      className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      aria-label={`Abrir detalle del plan #${planId}`}
    >
      {chip}
    </button>
  ) : (
    <span className="inline-flex">{chip}</span>
  );

  return (
    <AppTooltip
      variant="dense"
      title={tooltipTitle}
      subtitle={tooltipSubtitle}
      rows={tooltipRows}
      footer={tooltipFooter}
      placement="top"
    >
      {wrapped}
    </AppTooltip>
  );
}
