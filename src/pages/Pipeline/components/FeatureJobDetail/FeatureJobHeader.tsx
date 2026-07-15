import { Chip } from "@heroui/chip";
import { Clock, MessageCircle } from "lucide-react";
import {
  featureJobStatusColor, featureJobStatusLabel,
} from "../../../../api/labels";
import type { FeatureJob, PlanKind } from "../../../../api/types";
import { AppTooltip } from "../../../../components/ChartTooltipCard";
import { CopyButton } from "../../../../components/CopyButton";
import { formatDateTime } from "../../../Plans/utils/formatDateTime";
import { durationSeconds, formatShortDuration } from "../../utils/jobTiming";
import { PlanChip } from "../PlanChip";

export interface FeatureJobHeaderProps {
  jobId: number;
  job: FeatureJob | undefined;
  planId: number;
  /** Kind del plan asociado — resuelto por el caller como
   *  `job?.plan_kind ?? lite.plan_kind` porque el detail del feature_job
   *  devuelve `plan_kind: null` (bug MCP #1991) y el spread `{...lite, ...data}`
   *  pisa el valor bueno del lite. Sin este fallback el chip cae al
   *  label genérico "plan #<id>" en lugar de "Feature request #<id>". */
  planKindHint?: PlanKind | null;
  onOpenPlan?: (planId: number) => void;
  copyText?: string;
}

/** Header sticky del detalle: title + status chip + awaiting chip + plan chip
 *  en la fila superior, meta (service/rondas/design/feedback/timestamps) en
 *  la fila inferior. Compacto — no aporta scroll. */
export function FeatureJobHeader({
  jobId, job, planId, planKindHint, onOpenPlan, copyText,
}: FeatureJobHeaderProps) {
  const runSeconds = durationSeconds(job?.requested_at, job?.finished_at);
  const showFeedback = typeof job?.feedback_count === "number"
    && job.feedback_count > 0;
  return (
    <header className="px-4 md:px-6 py-3 border-b border-divider flex-shrink-0 space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <h2 className="text-base md:text-lg font-semibold text-foreground">
            Feature #{jobId}
          </h2>
          {job && (
            <Chip size="sm" variant="flat" color={featureJobStatusColor(job.status)}>
              {featureJobStatusLabel(job.status)}
            </Chip>
          )}
          {job?.awaiting_kind && (
            <Chip size="sm" variant="flat" color="warning">
              Esperando {job.awaiting_kind}
            </Chip>
          )}
          <PlanChip
            planId={planId}
            onOpen={onOpenPlan}
            planKindHint={planKindHint}
          />
        </div>
        {job && copyText && (
          <CopyButton
            text={copyText}
            ariaLabel="Copiar el detalle del feature"
            tooltip="Copiar el detalle del feature al portapapeles"
          />
        )}
      </div>
      {job && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-default-500">
          {job.service_slug ? <code>{job.service_slug}</code> : null}
          <span>{job.rounds === 1 ? "1 ronda" : `${job.rounds} rondas`}</span>
          {typeof job.design_job_id === "number" && (
            <AppTooltip variant="action" title={`Diseño de origen: Diseño #${job.design_job_id}`}>
              <Chip size="sm" variant="flat" color="secondary">
                Diseño #{job.design_job_id}
              </Chip>
            </AppTooltip>
          )}
          {showFeedback && (
            <span className="flex items-center gap-1">
              <MessageCircle size={12} className="text-default-400" />
              {job.feedback_count} feedback{job.feedback_count === 1 ? "" : "s"}
            </span>
          )}
          {job.requested_at && (
            <AppTooltip variant="action" title={`Encolado: ${job.requested_at}`}>
              <span className="flex items-center gap-1">
                <Clock size={12} className="text-default-400" />
                Encolado {formatDateTime(job.requested_at)}
              </span>
            </AppTooltip>
          )}
          {job.finished_at && (
            <AppTooltip variant="action" title={`Terminó: ${job.finished_at}`}>
              <span>Terminó {formatDateTime(job.finished_at)}</span>
            </AppTooltip>
          )}
          {runSeconds != null && (
            <span>Duración {formatShortDuration(runSeconds)}</span>
          )}
        </div>
      )}
    </header>
  );
}
