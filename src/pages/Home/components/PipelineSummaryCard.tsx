import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { ArrowUpRight, GitBranch } from "lucide-react";
import { Link } from "react-router-dom";
import { usePipelineSummary } from "../../Pipeline/hooks/usePipelineSummary";
import type { PipelineStage } from "../../Pipeline/hooks/useJobBucketCounts";
import { ProgressBar } from "../../Metrics/components/charts/ProgressBar";
import { chartColors } from "../../../lib/chartColors";

const STAGE_LABEL: Record<PipelineStage, string> = {
  triage: "Triage",
  design: "Diseño",
  feature: "Feature",
};

const STAGES: PipelineStage[] = ["triage", "design", "feature"];

/** Pipeline autofix/feature — 3 etapas con proporción de jobs pendientes
 *  de humano sobre el total. Fuente: `usePipelineSummary` (comparte cache
 *  con el sidebar dot). */
export function PipelineSummaryCard() {
  const summary = usePipelineSummary();

  const totalHuman =
    summary.counts.awaiting_answers + summary.counts.needs_human;
  const totalAll =
    summary.totalByStage.triage
    + summary.totalByStage.design
    + summary.totalByStage.feature;

  return (
    <Card shadow="sm" className="flex flex-col h-full min-h-[220px]">
      <CardHeader className="flex flex-col items-start gap-1 flex-shrink-0">
        <div className="flex items-center gap-2 w-full">
          <GitBranch size={16} className="text-default-500" />
          <h2 className="text-base font-semibold text-foreground">
            Pipeline
          </h2>
          <Chip size="sm" variant="flat" className="ml-1">
            {totalAll}
          </Chip>
          {totalHuman > 0 && (
            <Chip size="sm" variant="flat" color="warning">
              {totalHuman} pendientes
            </Chip>
          )}
          <Link
            to="/feature-requests?tab=pipeline"
            className="ml-auto inline-flex items-center gap-1 text-xs text-primary hover:underline"
          >
            Ver pipeline <ArrowUpRight size={12} />
          </Link>
        </div>
        <p className="text-xs text-default-500">
          Jobs por etapa. La barra marca la porción que espera humano.
        </p>
      </CardHeader>
      <CardBody className="pt-0 space-y-2 flex-1 min-h-0 overflow-y-auto">
        {STAGES.map((stage) => {
          const buckets = summary.countsByStage[stage];
          const total = summary.totalByStage[stage];
          const awaiting =
            (buckets.awaiting_answers ?? 0) + (buckets.needs_human ?? 0);
          const color =
            awaiting === 0
              ? chartColors.success
              : awaiting >= total * 0.5
              ? chartColors.danger
              : chartColors.warning;
          return (
            <div key={stage} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-foreground">
                  {STAGE_LABEL[stage]}
                </span>
                <span className="text-[10px] text-default-500 tabular-nums">
                  {awaiting} de {total}
                </span>
              </div>
              <ProgressBar
                value={awaiting}
                max={total > 0 ? total : 1}
                color={color}
                showRatio={false}
                ariaLabel={`Pendientes humanos en ${STAGE_LABEL[stage]}`}
              />
            </div>
          );
        })}
        {totalAll === 0 && !summary.isLoading && (
          <p className="text-sm text-default-500">
            Sin jobs en el pipeline.
          </p>
        )}
      </CardBody>
    </Card>
  );
}
