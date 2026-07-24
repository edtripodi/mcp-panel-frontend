import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Clock, MessageSquare } from "lucide-react";
import { mcp } from "../../../api/managementClient";
import { designJobStatusColor, designJobStatusLabel } from "../../../api/labels";
import type { DesignJob, FeatureFlow } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { CopyButton } from "../../../components/CopyButton";
import { MarkdownView } from "../../../components/MarkdownView";
import type { PipelineModalView } from "../types/modalView";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import { humanizeValidatorHeadings } from "../utils/humanizeValidatorHeadings";
import { durationSeconds, formatShortDuration } from "../utils/jobTiming";
import { useAnswerDraft } from "../utils/useAnswerDraft";
import { useAnswerDesignJob } from "../hooks/useDesignJobMutations";
import { AnswerQuestionsInline } from "./AnswerQuestionsInline";
import { StructuredAnswerBlock } from "./StructuredAnswerBlock";
import { JobPlanSummary } from "./JobPlanSummary";
import { PlanChip } from "./PlanChip";
import { PipelineTraceability } from "./PipelineTraceability";

function buildCopyText(job: DesignJob): string {
  const runSeconds = durationSeconds(job.requested_at, job.finished_at);
  return [
    `# Diseño #${job.id}`,
    `FR de origen: #${job.plan_id}`,
    `Service: ${job.service_slug ?? "—"}`,
    `Status: ${designJobStatusLabel(job.status)}`,
    `Rondas: ${job.rounds}`,
    job.requested_at ? `Encolado: ${job.requested_at}` : null,
    job.finished_at ? `Terminó: ${job.finished_at}` : null,
    runSeconds != null ? `Duración: ${formatShortDuration(runSeconds)}` : null,
    job.last_error?.trim() ? `\n## Último error\n${job.last_error.trim()}` : null,
    job.questions_md?.trim()
      ? `\n## Preguntas del designer\n${job.questions_md.trim()}`
      : null,
    job.design_md?.trim()
      ? `\n## Diseño propuesto\n${job.design_md.trim()}`
      : null,
  ].filter((l) => l !== null).join("\n");
}

export interface DesignJobDetailProps {
  /** Job lite de la card (fallback + service_slug); se refetchea el detalle. */
  lite: DesignJob;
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

/** Detalle de una corrida del designer (`GET /design_jobs/{id}`): preguntas
 *  abiertas del ping-pong + diseño producido. Expone las acciones answer
 *  (gate read_public, inline en el warning card) y approve (gate staff-BE
 *  del slug o admin). */
export function DesignJobDetail({
  lite, onClose, onOpenAction, onOpenPlan, variant = "management",
}: DesignJobDetailProps) {
  const jobId = lite.id;

  const { data, isLoading, error } = useQuery({
    queryKey: ["getDesignJob", jobId],
    queryFn: async () => (
      await mcp.get<DesignJob>(`/api/management/design_jobs/${jobId}`)
    ).data,
  });
  const job: DesignJob | undefined = data ? { ...lite, ...data } : undefined;
  const serviceSlug = job?.service_slug ?? lite.service_slug ?? "";

  // Permisos por acción del server (FR MCP #1949). El BE ya incluye admin,
  // staff BE del slug/tech_lead y grants finos (`answer_design`,
  // `approve_design`) en cada boolean; el FE los refleja tal cual y el server
  // revalida al invocar. `undefined | null` (payload viejo / cache) → falla
  // cerrada. Ojo: `can_answer` NO es `read_public` — un lector VE el job pero
  // recibe `false`.
  const perms = job?.permissions;
  const allowedAnswer = perms?.can_answer ?? false;
  const allowedApprove = perms?.can_approve ?? false;

  // Visibilidad por status: cuándo cada acción TIENE SENTIDO (ortogonal al
  // permiso).
  const canAnswer = job?.status === "awaiting_answers";
  const canOpenApprove = job?.status === "ready";
  // `interactive` alimenta el form de submit inline: status permite Y el
  // server autoriza al caller.
  const interactive = variant === "management" && canAnswer && allowedAnswer;

  // Guarda contra `plan_has_active_feature_job` (409): si ya hay un FeatureJob
  // no-terminal para el plan, el approve rebotaría con ese código.
  // Compartimos cache con `PipelineTraceability` (misma queryKey).
  const { data: flow } = useQuery({
    queryKey: ["getFeatureFlow", lite.plan_id],
    queryFn: async () => (
      await mcp.get<FeatureFlow>(`/api/management/plans/${lite.plan_id}/feature-flow`)
    ).data,
    retry: false,
  });
  const activeFeatureJob =
    flow?.feature_job
    && !["merged", "failed", "cancelled"].includes(flow.feature_job.status)
      ? flow.feature_job
      : null;

  // Modo estructurado nuevo (FR MCP #2111): cuando el server manda
  // `questions[]`, delegamos todo (render + submit + resume) a
  // `StructuredAnswerBlock`. El `draft`/`answer` legacy sigue vivo como
  // fallback para jobs viejos sin `questions[]` (retro-compat).
  const hasStructuredQuestions = (job?.questions?.length ?? 0) > 0;

  const draft = useAnswerDraft("design", jobId, job?.questions_md);
  const answer = useAnswerDesignJob({ id: jobId, plan_id: lite.plan_id });

  const submitAnswer = () => {
    answer.mutate(draft.composed, { onSuccess: () => draft.reset() });
  };

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-3 border-b border-divider flex-shrink-0 space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h2 className="text-base md:text-lg font-semibold text-foreground">
              Diseño #{jobId}
            </h2>
            {job && (
              <Chip size="sm" variant="flat" color={designJobStatusColor(job.status)}>
                {designJobStatusLabel(job.status)}
              </Chip>
            )}
            <PlanChip
              planId={lite.plan_id}
              onOpen={onOpenPlan}
              planKindHint={lite.plan_kind}
            />
          </div>
          {job && (
            <CopyButton
              text={buildCopyText(job)}
              ariaLabel="Copiar el detalle del diseño"
              tooltip="Copiar el detalle del diseño al portapapeles"
            />
          )}
        </div>
        {job && (serviceSlug || job.rounds > 0
          || job.requested_at || job.finished_at) && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-default-500">
            {serviceSlug ? <code>{serviceSlug}</code> : null}
            <span>{job.rounds === 1 ? "1 ronda" : `${job.rounds} rondas`}</span>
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
            {(() => {
              const secs = durationSeconds(job.requested_at, job.finished_at);
              return secs != null
                ? <span>Duración {formatShortDuration(secs)}</span>
                : null;
            })()}
          </div>
        )}
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        {isLoading ? (
          <Spinner size="sm" label="Cargando diseño…" />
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
            {job.last_error?.trim() && (
              <section className="bg-danger-50 border border-danger-200 rounded-md p-3 space-y-1">
                <p className="text-xs font-semibold text-danger-700 uppercase flex items-center gap-1">
                  <AlertTriangle size={12} /> Último error del worker
                </p>
                <p className="text-xs text-danger-700 font-mono whitespace-pre-wrap break-all">
                  {job.last_error}
                </p>
              </section>
            )}
            {hasStructuredQuestions ? (
              <section className="bg-warning-50 border border-warning-200 rounded-md p-3 space-y-3">
                <p className="text-xs font-semibold text-warning-700 uppercase">
                  Preguntas del designer
                </p>
                <StructuredAnswerBlock
                  kind="design"
                  job={{ id: jobId, plan_id: lite.plan_id }}
                  questions={job.questions ?? []}
                  interactive={interactive}
                  onResumed={onClose}
                />
              </section>
            ) : job.questions_md?.trim() && (
              <section className="bg-warning-50 border border-warning-200 rounded-md p-3 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-warning-700 uppercase">
                    Preguntas del designer
                  </p>
                  {interactive && draft.isStructured && (
                    <span className="text-xs text-warning-700">
                      {draft.answeredCount} de {draft.questions.length} respondidas
                    </span>
                  )}
                </div>
                {interactive ? (
                  <>
                    <AnswerQuestionsInline
                      draft={draft}
                      humanizedQuestionsMd={humanizeValidatorHeadings(job.questions_md)}
                      fallbackPlaceholder="Markdown libre. Retoma la MISMA sesión del designer (no arranca de cero)."
                      fallbackDescription="El design-worker suma un round y sigue con tu respuesta. Podés dejar preguntas sin responder — se re-preguntan la próxima ronda."
                    />
                    {answer.isError && <ApiErrorMessage error={answer.error} />}
                  </>
                ) : (
                  <MarkdownView
                    source={humanizeValidatorHeadings(job.questions_md)}
                    enhanceCode
                  />
                )}
              </section>
            )}
            {job.design_md?.trim() ? (
              <section className="space-y-2">
                <p className="text-xs font-semibold text-default-500 uppercase">
                  Diseño propuesto
                </p>
                <MarkdownView
                  source={humanizeValidatorHeadings(job.design_md)}
                  enhanceCode
                />
              </section>
            ) : !job.questions_md?.trim() && (
              <p className="text-sm text-default-400 italic">
                {job.status === "failed"
                  ? "La corrida falló sin producir diseño."
                  : "El designer todavía no produjo un diseño."}
              </p>
            )}
          </>
        )}
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        {interactive && job && !hasStructuredQuestions && (
          <Button
            size="sm"
            color="primary"
            startContent={<MessageSquare size={14} />}
            isDisabled={!draft.canSubmit || answer.isPending}
            isLoading={answer.isPending}
            onPress={submitAnswer}
          >
            {draft.isStructured ? "Enviar respuestas" : "Enviar respuesta"}
          </Button>
        )}
        {variant === "management" && job && canOpenApprove && (
          activeFeatureJob ? (
            <AppTooltip
              variant="action"
              title={`Ya existe Feature #${activeFeatureJob.id} (${activeFeatureJob.status}) para este plan. El approve rebotaría con plan_has_active_feature_job.`}
            >
              <span>
                <Button
                  size="sm"
                  color="success"
                  isDisabled
                  startContent={<CheckCircle2 size={14} />}
                >
                  Revisar / aprobar
                </Button>
              </span>
            </AppTooltip>
          ) : allowedApprove ? (
            <Button
              size="sm"
              color="success"
              startContent={<CheckCircle2 size={14} />}
              onPress={() => onOpenAction({ kind: "design_approve", job })}
            >
              Revisar / aprobar
            </Button>
          ) : (
            <AppTooltip variant="action" title="Requiere ser staff del backend del slug o admin.">
              <span>
                <Button
                  size="sm"
                  color="success"
                  isDisabled
                  startContent={<CheckCircle2 size={14} />}
                >
                  Revisar / aprobar
                </Button>
              </span>
            </AppTooltip>
          )
        )}
        <Button size="sm" variant="light" onPress={onClose}>Cerrar</Button>
      </footer>
    </div>
  );
}
