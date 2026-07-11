import { Chip } from "@heroui/chip";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Lightbulb } from "lucide-react";
import { mcp } from "../../../api/managementClient";
import { PLAN_KIND_LABELS } from "../../../api/labels";
import type { PlanFull } from "../../../api/types";
import { KIND_COLOR } from "../../Plans/utils/planChipColors";

export interface PlanChipProps {
  planId: number;
  /** Handler para abrir el detalle del plan asociado. Sin él, el chip
   *  queda estático (informativo). */
  onOpen?: (planId: number) => void;
}

/** Chip compacto del plan de origen — se monta en la fila de status del
 *  header de los JobDetail. Cuando se provee `onOpen`, es un botón que
 *  abre el modal de detalle del plan (kind determina el contenido:
 *  bug/feature_request/directive/plan). Refetch comparte cache
 *  (`getPlan/{id}`) con `JobPlanSummary` y `PlanDetail`. */
export function PlanChip({ planId, onOpen }: PlanChipProps) {
  const { data: plan } = useQuery({
    queryKey: ["getPlan", planId],
    queryFn: async () => (
      await mcp.get<PlanFull>(`/api/management/plans/${planId}`)
    ).data,
    staleTime: 60_000,
  });

  const kindColor = plan ? KIND_COLOR[plan.kind] : "default";
  const kindLabel = plan ? PLAN_KIND_LABELS[plan.kind] ?? plan.kind : "plan";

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

  if (!onOpen) return chip;
  return (
    <button
      type="button"
      onClick={() => onOpen(planId)}
      className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      aria-label={`Abrir detalle del plan #${planId}`}
      title="Abrir detalle del plan"
    >
      {chip}
    </button>
  );
}
