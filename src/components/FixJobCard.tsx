import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import {
  GitBranch, GitCommitHorizontal, Maximize2, RotateCw,
} from "lucide-react";
import type { FixJob, FixJobOutcome, FixJobStatus } from "../api/types";
import { formatDateTime } from "../pages/Plans/utils/formatDateTime";
import { AppTooltip } from "./ChartTooltipCard";
import { FixJobLastErrorChip } from "./FixJobLastErrorChip";

const OUTCOME_LABEL: Record<FixJobOutcome, string> = {
  fixed: "Resuelto",
  no_fix_needed: "Sin fix necesario",
  needs_human: "Necesita humano",
  merged: "Mergeado",
};

const OUTCOME_COLOR: Record<
  FixJobOutcome,
  "default" | "success" | "warning" | "danger"
> = {
  fixed: "success",
  merged: "success",
  no_fix_needed: "default",
  needs_human: "warning",
};

const STATUS_LABEL: Record<FixJobStatus, string> = {
  queued: "En cola",
  running: "Ejecutando",
  verifying: "Verificando",
  pushed: "Pushed",
  failed: "Falló",
  abandoned: "Abandonado",
};

const STATUS_COLOR: Record<
  FixJobStatus,
  "default" | "primary" | "success" | "warning" | "danger"
> = {
  queued: "default",
  running: "primary",
  verifying: "primary",
  pushed: "success",
  failed: "danger",
  abandoned: "default",
};

export interface FixJobCardProps {
  job: FixJob;
  /** Callback al pedir abrir el detalle completo del fix_job. La página
   *  contenedora monta el modal full-screen. */
  onOpenDetail: (job: FixJob) => void;
  /** Si está, se llama al hacer click en el header "bug #M" para abrir el
   *  bug subyacente en otro modal. */
  onOpenBug?: (planId: number) => void;
  /** Si está, se llama al pedir re-encolar el fix_job. La página contenedora
   *  resuelve el PlanFull (por `plan_id`) y abre `PlanRequeueAutofixForm`. */
  onRequeueBug?: (planId: number) => void;
  /** Si true, muestra un chip con `service_slug` del job. Útil en el
   *  panel global de fix_jobs (en /plans no hace falta porque ya estás
   *  parado en un service). Default false. */
  showServiceSlug?: boolean;
}

/** Card unitaria de un FixJob: chips de status/outcome, branch+sha y tiempos.
 *  El detalle completo (timeline, pipeline, costos, diff) vive en el modal
 *  full-screen que se abre con "Ver detalle". */
export function FixJobCard({
  job, onOpenDetail, onOpenBug, onRequeueBug, showServiceSlug = false,
}: FixJobCardProps) {
  const outcomeLabel = job.outcome
    ? (OUTCOME_LABEL[job.outcome] ?? job.outcome)
    : null;
  const outcomeColor = job.outcome ? OUTCOME_COLOR[job.outcome] : "default";
  const statusLabel = STATUS_LABEL[job.status] ?? job.status;
  const statusColor = STATUS_COLOR[job.status] ?? "default";
  const shortSha = job.result_commit ? job.result_commit.slice(0, 7) : null;

  return (
    <li className="border border-default-200 rounded-md p-3 space-y-2 hover:border-default-300 transition-colors">
      <div className="flex flex-wrap items-center gap-2">
        <code className="text-xs text-default-500">job #{job.id}</code>
        {onOpenBug ? (
          <button
            type="button"
            onClick={() => onOpenBug(job.plan_id)}
            className="text-xs text-primary hover:underline"
            aria-label={`Abrir bug #${job.plan_id}`}
          >
            <code>bug #{job.plan_id}</code>
          </button>
        ) : (
          <code className="text-xs text-default-500">bug #{job.plan_id}</code>
        )}
        <Chip size="sm" variant="flat" color={statusColor}>
          {statusLabel}
        </Chip>
        {outcomeLabel && (
          <Chip size="sm" variant="bordered" color={outcomeColor}>
            {outcomeLabel}
          </Chip>
        )}
        {showServiceSlug && (
          <Chip size="sm" variant="flat" color="default">
            <code className="text-xs">{job.service_slug}</code>
          </Chip>
        )}
        <FixJobLastErrorChip lastError={job.last_error} />
        <div className="ml-auto flex items-center gap-2">
          {onRequeueBug && (job.last_error || job.status === "failed") && (
            <AppTooltip variant="action" title="Reencolar corrida fallida (requiere reopen_bug).">
              <Button
                size="sm"
                variant="flat"
                color="warning"
                isIconOnly
                aria-label={`Reencolar bug #${job.plan_id}`}
                onPress={() => onRequeueBug(job.plan_id)}
              >
                <RotateCw size={14} />
              </Button>
            </AppTooltip>
          )}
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

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-default-600">
        {job.result_branch && (
          <span className="flex items-center gap-1">
            <GitBranch size={12} className="text-default-400" />
            <code>{job.result_branch}</code>
          </span>
        )}
        {shortSha && (
          <AppTooltip variant="action" title={job.result_commit ?? ""}>
            <span className="flex items-center gap-1">
              <GitCommitHorizontal size={12} className="text-default-400" />
              <code>{shortSha}</code>
            </span>
          </AppTooltip>
        )}
        {job.picked_at && (
          <span>
            <span className="text-default-400">Iniciado:</span>{" "}
            {formatDateTime(job.picked_at)}
          </span>
        )}
        {job.finished_at && (
          <span>
            <span className="text-default-400">Terminado:</span>{" "}
            {formatDateTime(job.finished_at)}
          </span>
        )}
      </div>
    </li>
  );
}
