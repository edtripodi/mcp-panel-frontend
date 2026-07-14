import { Chip } from "@heroui/chip";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Lightbulb } from "lucide-react";
import { mcp } from "../../../api/managementClient";
import { PLAN_KIND_LABELS } from "../../../api/labels";
import type { PlanFull, PlanKind } from "../../../api/types";
import { KIND_COLOR } from "../../Plans/utils/planChipColors";

export interface PlanChipProps {
  planId: number;
  /** Handler para abrir el detalle del plan asociado. Sin él, el chip
   *  queda estático (informativo). */
  onOpen?: (planId: number) => void;
  /** Kind del plan si el caller ya lo conoce (ej. `job.plan_kind` del
   *  lite del pipeline, FR MCP #1865). Cuando se provee, el chip skippea
   *  el `getPlan` interno — no hace falta pegarle al `/plans/{id}` solo
   *  para pintar el color/label. */
  planKindHint?: PlanKind | null;
}

/** Chip compacto del plan de origen — se monta en la fila de status del
 *  header de los JobDetail. Cuando se provee `onOpen`, es un botón que
 *  abre el modal de detalle del plan (kind determina el contenido:
 *  bug/feature_request/directive/plan). Refetch comparte cache
 *  (`getPlan/{id}`) con `JobPlanSummary` y `PlanDetail`. */
export function PlanChip({ planId, onOpen, planKindHint }: PlanChipProps) {
  const { data: plan } = useQuery({
    queryKey: ["getPlan", planId],
    queryFn: async () => (
      await mcp.get<PlanFull>(`/api/management/plans/${planId}`)
    ).data,
    staleTime: 60_000,
    // Si el caller ya conoce el kind, no hace falta pegar al server para
    // pintar el chip. El fetch quedaría disparado por otros consumers
    // (JobPlanSummary) si necesitan el body_md.
    enabled: planKindHint == null,
  });

  const effectiveKind = plan?.kind ?? planKindHint ?? null;
  const kindColor = effectiveKind ? KIND_COLOR[effectiveKind] : "default";
  const kindLabel = effectiveKind
    ? (PLAN_KIND_LABELS[effectiveKind] ?? effectiveKind)
    : "plan";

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
