import { Chip } from "@heroui/chip";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { mcp } from "../../../api/managementClient";
import {
  designJobStatusColor, designJobStatusLabel,
  featureJobStatusColor, featureJobStatusLabel,
  triageClassificationColor, triageClassificationLabel,
} from "../../../api/labels";
import type { FeatureFlow } from "../../../api/types";
import { FeatureRefChip } from "../../../components/FeatureRefChip";

export interface PipelineTraceabilityProps {
  /** plan_id (FR) del job actual. */
  planId: number;
}

/** Banda de trazabilidad del pipeline: resalta el FR de origen y encadena
 *  factibilidad → diseño → feature (con ids + status de cada etapa). Fetchea
 *  el timeline ensamblado (`feature-flow`, misma query-key que
 *  PlanFeatureFlowTab → comparte cache). Si el plan no tiene flow (ej. no es
 *  feature_request), degrada a mostrar sólo el FR. */
export function PipelineTraceability({ planId }: PipelineTraceabilityProps) {
  const { data: flow } = useQuery({
    queryKey: ["getFeatureFlow", planId],
    queryFn: async () => (
      await mcp.get<FeatureFlow>(`/api/management/plans/${planId}/feature-flow`)
    ).data,
    // La trazabilidad es complementaria: si falla (plan sin flow), no rompe
    // el detalle — degradamos al chip de FR.
    retry: false,
  });

  const feasibility = flow?.feasibility;
  const design = flow?.design_job;
  const feature = flow?.feature_job;

  return (
    <section className="border border-default-200 rounded-md p-3 space-y-2 bg-default-50">
      <p className="text-xs font-semibold text-default-500 uppercase">
        Trazabilidad del pipeline
      </p>
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1.5">
        <FeatureRefChip planId={planId} />

        {feasibility?.verdict && (
          <>
            <ArrowRight size={14} className="text-default-400 shrink-0" />
            <Chip
              size="sm"
              variant="flat"
              color={triageClassificationColor(feasibility.verdict)}
            >
              Factibilidad: {triageClassificationLabel(feasibility.verdict)}
            </Chip>
          </>
        )}

        {design && (
          <>
            <ArrowRight size={14} className="text-default-400 shrink-0" />
            <Chip
              size="sm"
              variant="flat"
              color={designJobStatusColor(design.status)}
            >
              Diseño #{design.id}: {designJobStatusLabel(design.status)}
            </Chip>
          </>
        )}

        {feature && (
          <>
            <ArrowRight size={14} className="text-default-400 shrink-0" />
            <Chip
              size="sm"
              variant="flat"
              color={featureJobStatusColor(feature.status)}
            >
              Feature #{feature.id}: {featureJobStatusLabel(feature.status)}
            </Chip>
          </>
        )}
      </div>
    </section>
  );
}
