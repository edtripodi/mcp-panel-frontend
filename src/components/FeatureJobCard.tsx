import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import {
  AlertTriangle, Clock, GitBranch, GitCommitHorizontal, HelpCircle,
  Maximize2, MessageCircle,
} from "lucide-react";
import { featureJobStatusColor, featureJobStatusLabel } from "../api/labels";
import type { FeatureJob } from "../api/types";
import { formatDateTime } from "../pages/Plans/utils/formatDateTime";
import {
  durationSeconds, formatShortDuration,
} from "../pages/Pipeline/utils/jobTiming";
import { latestVerdicts } from "../pages/Pipeline/utils/featureVerdicts";
import { AppTooltip } from "./ChartTooltipCard";
import { FeatureRefChip } from "./FeatureRefChip";
import { VerdictChip } from "./VerdictChip";

export interface FeatureJobCardProps {
  job: FeatureJob;
  onOpenDetail: (job: FeatureJob) => void;
  showServiceSlug?: boolean;
}

/** Card de una corrida del executor (Fase C). Chips de status + veredictos
 *  del último round por validator + branch/commit/design ref + trazabilidad
 *  de fechas y errores del worker. */
export function FeatureJobCard({
  job, onOpenDetail, showServiceSlug = false,
}: FeatureJobCardProps) {
  const shortSha = job.result_commit ? job.result_commit.slice(0, 7) : null;
  const verdicts = latestVerdicts(job.verdicts);
  const runSeconds = durationSeconds(job.requested_at, job.finished_at);
  const lastError = job.last_error?.trim();
  const showFeedback = typeof job.feedback_count === "number"
    && job.feedback_count > 0;

  return (
    <li className="border border-default-200 rounded-md p-3 space-y-2 hover:border-default-300 transition-colors">
      <div className="flex flex-wrap items-center gap-2">
        <code className="text-xs text-default-500">job #{job.id}</code>
        <FeatureRefChip planId={job.plan_id} />
        <Chip size="sm" variant="flat" color={featureJobStatusColor(job.status)}>
          {featureJobStatusLabel(job.status)}
        </Chip>
        {job.has_questions && (
          <Chip
            size="sm"
            variant="flat"
            color="warning"
            startContent={<HelpCircle size={12} />}
          >
            Preguntas abiertas
          </Chip>
        )}
        {typeof job.design_job_id === "number" && (
          <AppTooltip variant="action" title={`Diseño de origen: design_job #${job.design_job_id}`}>
            <Chip size="sm" variant="flat" color="secondary">
              design #{job.design_job_id}
            </Chip>
          </AppTooltip>
        )}
        {showServiceSlug && job.service_slug && (
          <Chip size="sm" variant="flat" color="default">
            <code className="text-xs">{job.service_slug}</code>
          </Chip>
        )}
        <div className="ml-auto">
          <Button
            size="sm"
            variant="flat"
            color="primary"
            startContent={<Maximize2 size={14} />}
            onPress={() => onOpenDetail(job)}
          >
            Ver detalle
          </Button>
        </div>
      </div>

      {job.plan_title && (
        <p className="text-sm text-foreground font-medium">{job.plan_title}</p>
      )}

      {verdicts.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {verdicts.map((v) => (
            <VerdictChip
              key={v.validator_key}
              validatorKey={v.validator_key}
              state={v.state}
              detail={v.detail}
              round={v.round}
            />
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-default-500">
        <span>{job.rounds === 1 ? "1 ronda" : `${job.rounds} rondas`}</span>
        {showFeedback && (
          <span className="flex items-center gap-1">
            <MessageCircle size={12} className="text-default-400" />
            {job.feedback_count} feedback{job.feedback_count === 1 ? "" : "s"}
          </span>
        )}
        {job.branch && (
          <span className="flex items-center gap-1">
            <GitBranch size={12} className="text-default-400" />
            <code className="text-default-600">{job.branch}</code>
          </span>
        )}
        {shortSha && (
          <AppTooltip variant="action" title={job.result_commit ?? ""}>
            <span className="flex items-center gap-1">
              <GitCommitHorizontal size={12} className="text-default-400" />
              <code className="text-default-600">{shortSha}</code>
            </span>
          </AppTooltip>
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

      {lastError && (
        <div className="flex items-start gap-1.5 text-xs text-danger-600 bg-danger-50 border border-danger-200 rounded-md p-2">
          <AlertTriangle size={12} className="mt-0.5 flex-shrink-0" />
          <span className="line-clamp-2 font-mono break-all">
            {lastError}
          </span>
        </div>
      )}
    </li>
  );
}
