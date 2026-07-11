import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { Tooltip } from "@heroui/tooltip";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle, Clock, GitBranch, GitCommitHorizontal, GitMerge,
  MessageCircle, MessageSquare, RotateCw,
} from "lucide-react";
import { mcp } from "../../../api/managementClient";
import {
  featureJobStatusColor, featureJobStatusLabel, featureVerdictKeyLabel,
  featureVerdictLabel,
} from "../../../api/labels";
import type { FeatureJob } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { CopyButton } from "../../../components/CopyButton";
import { MarkdownView } from "../../../components/MarkdownView";
import { VerdictChip } from "../../../components/VerdictChip";
import { useChatPrefill } from "../../../contexts/ChatPrefillContext";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import type { PipelineModalView } from "../types/modalView";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import {
  buildFeatureAnswerContext,
  buildFeatureAnswerPrefill,
} from "../utils/answerPrefill";
import { latestVerdicts } from "../utils/featureVerdicts";
import { durationSeconds, formatShortDuration } from "../utils/jobTiming";
import { JobPlanSummary } from "./JobPlanSummary";
import { PlanChip } from "./PlanChip";
import { PipelineTraceability } from "./PipelineTraceability";

function buildCopyText(job: FeatureJob): string {
  const verdicts = latestVerdicts(job.verdicts);
  const verdictLine = verdicts.length > 0
    ? "Veredictos: " + verdicts
      .map((v) =>
        `${featureVerdictKeyLabel(v.validator_key)}=${featureVerdictLabel(v.state)}`)
      .join(" · ")
    : null;
  const runSeconds = durationSeconds(job.requested_at, job.finished_at);
  return [
    `# Feature · job #${job.id}`,
    `FR de origen: #${job.plan_id}`,
    `Service: ${job.service_slug ?? "—"}`,
    `Status: ${featureJobStatusLabel(job.status)}`,
    `Rondas: ${job.rounds}`,
    typeof job.design_job_id === "number"
      ? `Diseño de origen: design_job #${job.design_job_id}` : null,
    job.branch ? `Branch: ${job.branch}` : null,
    job.result_commit ? `Commit: ${job.result_commit}` : null,
    job.requested_at ? `Encolado: ${job.requested_at}` : null,
    job.finished_at ? `Terminó: ${job.finished_at}` : null,
    runSeconds != null ? `Duración: ${formatShortDuration(runSeconds)}` : null,
    typeof job.feedback_count === "number" && job.feedback_count > 0
      ? `Feedback recibido: ${job.feedback_count}` : null,
    verdictLine,
    job.last_error?.trim() ? `\n## Último error\n${job.last_error.trim()}` : null,
    job.questions_md?.trim()
      ? `\n## Preguntas del executor\n${job.questions_md.trim()}`
      : null,
  ].filter((l) => l !== null).join("\n");
}

export interface FeatureJobDetailProps {
  /** Job lite de la card (fallback + service_slug); se refetchea el detalle. */
  lite: FeatureJob;
  onClose: () => void;
  /** Pivotea a una vista de acción sobre el job ya resuelto. */
  onOpenAction: (view: PipelineModalView) => void;
  /** Abre el modal de detalle del plan asociado. Cuando no se provee, el
   *  chip del plan queda estático. */
  onOpenPlan?: (planId: number) => void;
  /** `"management"` (default) muestra los botones de acción del footer;
   *  `"audit"` los oculta — el detalle queda como consulta de infra. */
  variant?: "management" | "audit";
}

/** Detalle de una corrida del executor (`GET /feature_jobs/{id}`): verdicts
 *  V1/V2/V3 + branch/commit + preguntas abiertas. Expone answer (gate
 *  read_public), approve_merge y requeue (gate staff-BE del slug o admin). */
export function FeatureJobDetail({
  lite, onClose, onOpenAction, onOpenPlan, variant = "management",
}: FeatureJobDetailProps) {
  const { isAdmin, has } = useWorkspace();
  const { openChatWithPrefill } = useChatPrefill();
  const jobId = lite.id;
  const { data, isLoading, error } = useQuery({
    queryKey: ["getFeatureJob", jobId],
    queryFn: async () => (
      await mcp.get<FeatureJob>(`/api/management/feature_jobs/${jobId}`)
    ).data,
  });
  const job: FeatureJob | undefined = data ? { ...lite, ...data } : undefined;

  const verdicts = latestVerdicts(job?.verdicts);
  const shortSha = job?.result_commit ? job.result_commit.slice(0, 12) : null;
  const runSeconds = durationSeconds(job?.requested_at, job?.finished_at);
  const lastError = job?.last_error?.trim();
  const showFeedback = typeof job?.feedback_count === "number"
    && job.feedback_count > 0;

  // Gate de las decisiones (nota 387): staff backend del slug o admin. Proxy
  // staff-signal `create_plan` sobre el service; el server revalida igual.
  const serviceSlug = job?.service_slug ?? lite.service_slug ?? "";
  const canDecide = isAdmin
    || (!!serviceSlug && has("create_plan", { type: "service", id: serviceSlug }));

  const canAnswer = job?.status === "awaiting_answers";
  const canMerge = job?.status === "ready_review";
  const canRequeue = job?.status === "need_human" || job?.status === "failed";

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-3 border-b border-divider flex-shrink-0 space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h2 className="text-base md:text-lg font-semibold text-foreground">
              Feature · job #{jobId}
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
            <PlanChip planId={lite.plan_id} onOpen={onOpenPlan} />
          </div>
          {job && (
            <CopyButton
              text={buildCopyText(job)}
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
              <Tooltip content={`Diseño de origen: design_job #${job.design_job_id}`}>
                <Chip size="sm" variant="flat" color="secondary">
                  design #{job.design_job_id}
                </Chip>
              </Tooltip>
            )}
            {showFeedback && (
              <span className="flex items-center gap-1">
                <MessageCircle size={12} className="text-default-400" />
                {job.feedback_count} feedback{job.feedback_count === 1 ? "" : "s"}
              </span>
            )}
            {job.requested_at && (
              <Tooltip content={`Encolado: ${job.requested_at}`}>
                <span className="flex items-center gap-1">
                  <Clock size={12} className="text-default-400" />
                  Encolado {formatDateTime(job.requested_at)}
                </span>
              </Tooltip>
            )}
            {job.finished_at && (
              <Tooltip content={`Terminó: ${job.finished_at}`}>
                <span>Terminó {formatDateTime(job.finished_at)}</span>
              </Tooltip>
            )}
            {runSeconds != null && (
              <span>Duración {formatShortDuration(runSeconds)}</span>
            )}
          </div>
        )}
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        {isLoading ? (
          <Spinner size="sm" label="Cargando feature…" />
        ) : error || !job ? (
          <ApiErrorMessage error={error ?? new Error("Corrida no encontrada.")} />
        ) : (
          <>
            <JobPlanSummary
              planId={job.plan_id}
              planTitleFallback={job.plan_title}
              onOpenPlan={onOpenPlan}
            />
            <PipelineTraceability planId={job.plan_id} />
            <section className="space-y-2">
              <p className="text-xs font-semibold text-default-500 uppercase">
                Veredictos de verificación
              </p>
              {verdicts.length > 0 ? (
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
              ) : (
                <p className="text-sm text-default-400 italic">
                  Todavía sin veredictos (el executor no llegó a verificar).
                </p>
              )}
            </section>

            {(job.branch || shortSha) && (
              <section className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-default-600">
                {job.branch && (
                  <span className="flex items-center gap-1">
                    <GitBranch size={12} className="text-default-400" />
                    <code>{job.branch}</code>
                  </span>
                )}
                {shortSha && (
                  <Tooltip content={job.result_commit ?? ""}>
                    <span className="flex items-center gap-1">
                      <GitCommitHorizontal size={12} className="text-default-400" />
                      <code>{shortSha}</code>
                    </span>
                  </Tooltip>
                )}
              </section>
            )}

            {lastError && (
              <section className="bg-danger-50 border border-danger-200 rounded-md p-3 space-y-1">
                <p className="text-xs font-semibold text-danger-700 uppercase flex items-center gap-1">
                  <AlertTriangle size={12} /> Último error del worker
                </p>
                <p className="text-xs text-danger-700 font-mono whitespace-pre-wrap break-all">
                  {lastError}
                </p>
              </section>
            )}

            {job.questions_md?.trim() && (
              <section className="bg-warning-50 border border-warning-200 rounded-md p-3 space-y-2">
                <p className="text-xs font-semibold text-warning-700 uppercase">
                  Preguntas del executor
                </p>
                <MarkdownView source={job.questions_md} enhanceCode />
              </section>
            )}
          </>
        )}
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        {variant === "management" && job && canAnswer && (
          <Button
            size="sm"
            color="primary"
            variant="flat"
            startContent={<MessageSquare size={14} />}
            onPress={() =>
              openChatWithPrefill(
                buildFeatureAnswerPrefill(job),
                buildFeatureAnswerContext(job),
              )}
          >
            Contestar preguntas
          </Button>
        )}
        {variant === "management" && job && canRequeue && (
          <GatedDecisionButton
            allowed={canDecide}
            color="warning"
            icon={<RotateCw size={14} />}
            label="Reintentar"
            onPress={() => onOpenAction({ kind: "feature_requeue", job })}
          />
        )}
        {variant === "management" && job && canMerge && (
          <GatedDecisionButton
            allowed={canDecide}
            color="success"
            icon={<GitMerge size={14} />}
            label="Aprobar merge"
            onPress={() => onOpenAction({ kind: "feature_merge", job })}
          />
        )}
        <Button size="sm" variant="light" onPress={onClose}>Cerrar</Button>
      </footer>
    </div>
  );
}

/** Botón de decisión (merge/requeue) gateado por staff-signal. Cuando no
 *  está permitido, va disabled con tooltip (no se esconde: comunica que la
 *  acción existe pero requiere permiso). */
function GatedDecisionButton({
  allowed, color, icon, label, onPress,
}: {
  allowed: boolean;
  color: "success" | "warning";
  icon: React.ReactNode;
  label: string;
  onPress: () => void;
}) {
  if (allowed) {
    return (
      <Button size="sm" color={color} startContent={icon} onPress={onPress}>
        {label}
      </Button>
    );
  }
  return (
    <Tooltip content="Requiere ser staff del backend del slug o admin.">
      <span>
        <Button size="sm" color={color} isDisabled startContent={icon}>
          {label}
        </Button>
      </span>
    </Tooltip>
  );
}
