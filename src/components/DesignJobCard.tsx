import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { AlertTriangle, Clock, FileText, HelpCircle, Maximize2 } from "lucide-react";
import { designJobStatusColor, designJobStatusLabel } from "../api/labels";
import type { DesignJob } from "../api/types";
import { formatDateTime } from "../pages/Plans/utils/formatDateTime";
import {
  durationSeconds, formatShortDuration,
} from "../pages/Pipeline/utils/jobTiming";
import { AppTooltip } from "./ChartTooltipCard";
import { FeatureRefChip } from "./FeatureRefChip";

export interface DesignJobCardProps {
  job: DesignJob;
  onOpenDetail: (job: DesignJob) => void;
  showServiceSlug?: boolean;
}

/** Card de una corrida del designer (Fase B). Chips de status + badges de
 *  preguntas abiertas / diseño listo, con contador de rounds + trazabilidad
 *  de encolado, finalización y errores del worker. */
export function DesignJobCard({
  job, onOpenDetail, showServiceSlug = false,
}: DesignJobCardProps) {
  const runSeconds = durationSeconds(job.requested_at, job.finished_at);
  const lastError = job.last_error?.trim();

  return (
    <li className="border border-default-200 rounded-md p-3 space-y-2 hover:border-default-300 transition-colors">
      <div className="flex flex-wrap items-center gap-2">
        <code className="text-xs text-default-500">job #{job.id}</code>
        <FeatureRefChip planId={job.plan_id} />
        <Chip size="sm" variant="flat" color={designJobStatusColor(job.status)}>
          {designJobStatusLabel(job.status)}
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
        {job.has_design && (
          <Chip
            size="sm"
            variant="flat"
            color="success"
            startContent={<FileText size={12} />}
          >
            Diseño listo
          </Chip>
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

      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-default-500">
        <span>{job.rounds === 1 ? "1 ronda" : `${job.rounds} rondas`} de ping-pong</span>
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
