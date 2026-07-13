import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { AlertTriangle, Clock, Maximize2 } from "lucide-react";
import {
  planStatusLabel,
  triageClassificationColor, triageClassificationLabel,
  triageJobStatusColor, triageJobStatusLabel,
} from "../api/labels";
import type { TriageJob } from "../api/types";
import { formatDateTime } from "../pages/Plans/utils/formatDateTime";
import {
  durationSeconds, formatShortDuration,
} from "../pages/Pipeline/utils/jobTiming";
import { AppTooltip } from "./ChartTooltipCard";
import { FeatureRefChip } from "./FeatureRefChip";

export interface TriageJobCardProps {
  job: TriageJob;
  onOpenDetail: (job: TriageJob) => void;
  /** Muestra el chip de service_slug. Útil en la vista global (sin filtro
   *  de service fijo). */
  showServiceSlug?: boolean;
}

/** Card de una corrida del clasificador de intención (triage). Muestra la
 *  clasificación resultante + un extracto del razonamiento + trazabilidad
 *  de fechas y estado del plan de origen. */
export function TriageJobCard({
  job, onOpenDetail, showServiceSlug = false,
}: TriageJobCardProps) {
  const detail = job.classification_detail?.trim();
  // Un triage clasificado como algo distinto de `bug` fue ruteado al pipeline
  // de features → su plan es (o pasa a ser) un feature_request.
  const featureRoute = !!job.classification && job.classification !== "bug";
  const runSeconds = durationSeconds(job.picked_at, job.finished_at);
  const showAttempts = typeof job.attempts === "number" && job.attempts > 1;
  const lastError = job.last_error?.trim();

  return (
    <li className="border border-default-200 rounded-md p-3 space-y-2 hover:border-default-300 transition-colors">
      <div className="flex flex-wrap items-center gap-2">
        <code className="text-xs text-default-500">job #{job.id}</code>
        {featureRoute
          ? <FeatureRefChip planId={job.plan_id} />
          : (
            <code className="text-xs text-default-500">plan #{job.plan_id}</code>
          )}
        <Chip size="sm" variant="flat" color={triageJobStatusColor(job.status)}>
          {triageJobStatusLabel(job.status)}
        </Chip>
        {job.classification && (
          <Chip
            size="sm"
            variant="bordered"
            color={triageClassificationColor(job.classification)}
          >
            {triageClassificationLabel(job.classification)}
          </Chip>
        )}
        {job.plan_status && (
          <Chip size="sm" variant="flat" color="default">
            Plan: {planStatusLabel(job.plan_status)}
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
      {detail
        ? (
          <p className="text-xs text-default-600 line-clamp-2">{detail}</p>
        )
        : (
          <p className="text-xs text-default-400 italic">
            {job.status === "done"
              ? "Sin detalle del razonamiento"
              : "Clasificación en curso"}
          </p>
        )}

      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-default-500">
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
        {showAttempts && (
          <span>{job.attempts} intentos</span>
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
