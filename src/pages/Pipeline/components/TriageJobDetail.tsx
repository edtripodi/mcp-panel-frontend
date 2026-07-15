import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Clock, ExternalLink } from "lucide-react";
import { useEffect } from "react";
import { mcp } from "../../../api/managementClient";
import {
  planStatusLabel,
  triageClassificationColor, triageClassificationLabel,
  triageJobStatusColor, triageJobStatusLabel,
} from "../../../api/labels";
import type { TriageJob } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { CopyButton } from "../../../components/CopyButton";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import { durationSeconds, formatShortDuration } from "../utils/jobTiming";
import { JobPlanSummary } from "./JobPlanSummary";
import { PlanChip } from "./PlanChip";
import { PipelineTraceability } from "./PipelineTraceability";

/** Un triage clasificado como algo distinto de `bug` fue ruteado al pipeline
 *  de features → su plan es (o pasa a ser) un feature_request con flow. */
function isFeatureRoute(job: TriageJob): boolean {
  return !!job.classification && job.classification !== "bug";
}

function buildCopyText(job: TriageJob): string {
  const runSeconds = durationSeconds(job.picked_at, job.finished_at);
  return [
    `# Triage #${job.id}`,
    `Plan de origen: #${job.plan_id}`,
    job.plan_status ? `Estado del plan: ${planStatusLabel(job.plan_status)}` : null,
    `Service: ${job.service_slug ?? "—"}`,
    `Status: ${triageJobStatusLabel(job.status)}`,
    `Clasificación: ${triageClassificationLabel(job.classification)}`,
    typeof job.attempts === "number" ? `Intentos: ${job.attempts}` : null,
    job.requested_at ? `Encolado: ${job.requested_at}` : null,
    job.picked_at ? `Tomado por worker: ${job.picked_at}` : null,
    job.finished_at ? `Terminó: ${job.finished_at}` : null,
    runSeconds != null ? `Duración: ${formatShortDuration(runSeconds)}` : null,
    job.last_error?.trim() ? `\n## Último error\n${job.last_error.trim()}` : null,
    "",
    "## Razonamiento",
    job.classification_detail?.trim() || "(sin detalle)",
  ].filter((l) => l !== null).join("\n");
}

export interface TriageJobDetailProps {
  /** Job lite de la card (fallback + service_slug); se refetchea el detalle. */
  lite: TriageJob;
  onClose: () => void;
  /** Abre el modal de detalle del plan asociado (kind determina el
   *  contenido: bug/feature_request/directive/plan). Cuando no se provee,
   *  el chip del plan queda estático. */
  onOpenPlan?: (planId: number) => void;
}

/** Detalle de una corrida de triage (`GET /triage_jobs/{id}`): clasificación
 *  + razonamiento completo. Read-only (el override humano es `reclassify`,
 *  que vive en la sección Plans). */
export function TriageJobDetail({ lite, onClose, onOpenPlan }: TriageJobDetailProps) {
  const jobId = lite.id;
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ["getTriageJob", jobId],
    queryFn: async () => (
      await mcp.get<TriageJob>(`/api/management/triage_jobs/${jobId}`)
    ).data,
  });
  // Merge: el detalle puede no traer service_slug/plan_title; caemos al lite.
  const job: TriageJob | undefined = data
    ? { ...lite, ...data }
    : undefined;
  const featureRoute = job ? isFeatureRoute(job) : false;

  // El endpoint devuelve `plan` embebido (FR MCP #1896). Al llegar,
  // hidratamos el cache de `getPlan` para que cualquier consumer con la
  // misma queryKey (JobPlanSummary + el modal PlanDetail) lea del cache
  // directamente y no dispare un 2º round-trip.
  useEffect(() => {
    if (data?.plan?.id != null) {
      qc.setQueryData(["getPlan", data.plan.id], data.plan);
    }
  }, [data?.plan, qc]);

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-3 border-b border-divider flex-shrink-0 space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h2 className="text-base md:text-lg font-semibold text-foreground">
              Triage #{jobId}
            </h2>
            {job && (
              <Chip size="sm" variant="flat" color={triageJobStatusColor(job.status)}>
                {triageJobStatusLabel(job.status)}
              </Chip>
            )}
            {job?.classification && (
              <Chip
                size="sm"
                variant="bordered"
                color={triageClassificationColor(job.classification)}
              >
                {triageClassificationLabel(job.classification)}
              </Chip>
            )}
            <PlanChip
              planId={lite.plan_id}
              onOpen={onOpenPlan}
              planKindHint={job?.plan_kind ?? lite.plan_kind}
            />
          </div>
          {job && (
            <CopyButton
              text={buildCopyText(job)}
              ariaLabel="Copiar el detalle del triage job"
              tooltip="Copiar el detalle del triage al portapapeles"
            />
          )}
        </div>
        {job && (job.plan_status || job.service_slug
          || typeof job.attempts === "number"
          || job.requested_at || job.picked_at || job.finished_at) && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-default-500">
            {job.plan_status && (
              <Chip size="sm" variant="flat" color="default">
                Plan: {planStatusLabel(job.plan_status)}
              </Chip>
            )}
            {job.service_slug && <code>{job.service_slug}</code>}
            {typeof job.attempts === "number" && (
              <span>{job.attempts} intento{job.attempts === 1 ? "" : "s"}</span>
            )}
            {job.requested_at && (
              <AppTooltip variant="action" title={`Encolado: ${job.requested_at}`}>
                <span className="flex items-center gap-1">
                  <Clock size={12} className="text-default-400" />
                  Encolado {formatDateTime(job.requested_at)}
                </span>
              </AppTooltip>
            )}
            {job.picked_at && (
              <AppTooltip variant="action" title={`Tomado: ${job.picked_at}`}>
                <span>Tomado {formatDateTime(job.picked_at)}</span>
              </AppTooltip>
            )}
            {job.finished_at && (
              <AppTooltip variant="action" title={`Terminó: ${job.finished_at}`}>
                <span>Terminó {formatDateTime(job.finished_at)}</span>
              </AppTooltip>
            )}
            {(() => {
              const secs = durationSeconds(job.picked_at, job.finished_at);
              return secs != null
                ? <span>Duración {formatShortDuration(secs)}</span>
                : null;
            })()}
          </div>
        )}
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        {isLoading ? (
          <Spinner size="sm" label="Cargando corrida…" />
        ) : error || !job ? (
          <ApiErrorMessage error={error ?? new Error("Corrida no encontrada.")} />
        ) : (
          <>
            <JobPlanSummary
              planId={job.plan_id}
              planTitleFallback={job.plan_title}
              plan={job.plan}
              onOpenPlan={onOpenPlan}
            />
            {featureRoute && <PipelineTraceability planId={job.plan_id} />}
            {job.last_error?.trim() && (
              <div className="bg-danger-50 border border-danger-200 rounded-md p-3 space-y-1">
                <p className="text-xs font-semibold text-danger-700 uppercase flex items-center gap-1">
                  <AlertTriangle size={12} /> Último error del worker
                </p>
                <p className="text-xs text-danger-700 font-mono whitespace-pre-wrap break-all">
                  {job.last_error}
                </p>
              </div>
            )}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-default-500 uppercase">
                Razonamiento del clasificador
              </p>
              {job.classification_detail?.trim() ? (
                <p className="text-sm text-default-700 whitespace-pre-wrap">
                  {job.classification_detail}
                </p>
              ) : (
                <p className="text-sm text-default-400 italic">
                  {job.status === "done"
                    ? "El clasificador no dejó detalle del razonamiento."
                    : "Clasificación todavía en curso."}
                </p>
              )}
            </div>
          </>
        )}
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        {onOpenPlan && (
          <AppTooltip
            variant="action"
            title="Abrir el plan asociado. Las acciones (Reencolar auto-fix, Reclasificar, Marcar fixed, etc.) viven en el header del plan detail."
          >
            <Button
              size="sm"
              color="primary"
              variant="flat"
              startContent={<ExternalLink size={14} />}
              onPress={() => onOpenPlan(lite.plan_id)}
            >
              Abrir plan
            </Button>
          </AppTooltip>
        )}
        <Button size="sm" variant="light" onPress={onClose}>Cerrar</Button>
      </footer>
    </div>
  );
}
