import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Textarea } from "@heroui/input";
import { Modal, ModalContent } from "@heroui/modal";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  GitMerge,
  Info,
  MessageSquare,
  PenLine,
  RotateCw,
} from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import {
  designJobStatusColor,
  designJobStatusLabel,
  featureJobStatusColor,
  featureJobStatusLabel,
} from "../../../../api/labels";
import { mcp } from "../../../../api/managementClient";
import type {
  DesignJob,
  FeatureJob,
  PlanPipelineState,
} from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { MarkdownView } from "../../../../components/MarkdownView";
import { FeatureApproveMergeForm } from "../../../Pipeline/components/forms/FeatureApproveMergeForm";
import { FeatureRequeueForm } from "../../../Pipeline/components/forms/FeatureRequeueForm";
import {
  useAnswerDesignJob,
  useApproveDesignJob,
} from "../../../Pipeline/hooks/useDesignJobMutations";
import { useAnswerFeatureJob } from "../../../Pipeline/hooks/useFeatureJobMutations";
import {
  composeStructuredAnswers,
  parseDesignQuestions,
  type ParsedQuestion,
} from "../../../Pipeline/utils/parseQuestions";

export interface PlanResolutionActionsProps {
  pipeline: PlanPipelineState;
  /** Se dispara cuando el usuario completa una acción (answer/approve/merge/
   *  requeue) y quiere volver a la tabla. Consumido por el PlansModal para
   *  cerrar el modal completo — la UX target del user es "responder rápido
   *  y buscar el siguiente plan pendiente". */
  onClose?: () => void;
}

/** Bloque de acciones del pipeline dentro de la tab Resolución del PlanDetail.
 *  Delega según el `stage` (design/feature). Para `triage`/`fix` u otros
 *  estados sin acción humana disponible, muestra sólo un chip informativo. */
export function PlanResolutionActions(
  { pipeline, onClose }: PlanResolutionActionsProps,
) {
  if (pipeline.stage === "design") {
    return <DesignResolutionActions pipeline={pipeline} onClose={onClose} />;
  }
  if (pipeline.stage === "feature") {
    return <FeatureResolutionActions pipeline={pipeline} onClose={onClose} />;
  }
  return <StageInfoBanner pipeline={pipeline} />;
}

// ─── Design ────────────────────────────────────────────────────────────────

function DesignResolutionActions(
  { pipeline, onClose }: { pipeline: PlanPipelineState; onClose?: () => void },
) {
  const { data: job, isLoading, error } = useQuery({
    queryKey: ["getDesignJob", pipeline.job_id],
    queryFn: async () =>
      (
        await mcp.get<DesignJob>(
          `/api/management/design_jobs/${pipeline.job_id}`,
        )
      ).data,
    refetchInterval: (q) => pollFor(q.state.data?.status),
  });

  return (
    <ActionsSurface
      title={`Diseño · job #${pipeline.job_id}`}
      statusColor={designJobStatusColor(job?.status ?? pipeline.job_status)}
      statusLabel={designJobStatusLabel(job?.status ?? pipeline.job_status)}
    >
      {isLoading && <Spinner size="sm" label="Cargando job…" />}
      {error && <ApiErrorMessage error={error} />}
      {job?.status === "awaiting_answers" && (
        <DesignAnswerInline job={job} onSent={onClose} />
      )}
      {job?.status === "ready" && (
        <DesignApproveInline job={job} onSent={onClose} />
      )}
      {job && !ACTIONABLE_DESIGN.has(job.status) && (
        <p className="text-xs text-default-500">
          No hay acción pendiente sobre este diseño desde acá.
        </p>
      )}
    </ActionsSurface>
  );
}

const ACTIONABLE_DESIGN = new Set(["awaiting_answers", "ready"]);

function DesignAnswerInline(
  { job, onSent }: { job: DesignJob; onSent?: () => void },
) {
  const answer = useAnswerDesignJob(job);
  const send = (text: string) => answer.mutate(text, { onSuccess: onSent });

  return (
    <AnswerInline
      title="Contestar al designer"
      questionsMd={job.questions_md}
      description="Retoma la MISMA sesión del designer (+1 round). Podés dejar preguntas sin responder — se re-preguntan la próxima ronda."
      isPending={answer.isPending}
      isError={answer.isError}
      error={answer.error}
      onSend={send}
    />
  );
}

function DesignApproveInline(
  { job, onSent }: { job: DesignJob; onSent?: () => void },
) {
  const [commentMd, setCommentMd] = useState("");
  const submit = useApproveDesignJob(job);

  const send = (withComment: boolean) =>
    submit.mutate({ commentMd, withComment }, { onSuccess: onSent });

  const hasComment = commentMd.trim().length > 0;
  const busy = submit.isPending;

  return (
    <div className="space-y-3">
      {job.design_md?.trim() && (
        <details className="rounded-md border border-default-200 bg-default-50">
          <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-default-600 uppercase">
            Diseño propuesto
          </summary>
          <div className="px-3 py-2 border-t border-default-200">
            <MarkdownView source={job.design_md} />
          </div>
        </details>
      )}

      <InfoNote>
        <p>
          <strong>Aprobar</strong> (sin comentario) dispara el executor.
          <strong> Enviar ajuste</strong> (con comentario) devuelve el diseño al
          designer.
        </p>
      </InfoNote>

      <Textarea
        size="sm"
        variant="bordered"
        label="Comentario de ajuste (opcional)"
        placeholder="Ej: 'Antes de implementar, contemplá el backfill de flows huérfanos existentes.'"
        minRows={3}
        value={commentMd}
        onValueChange={setCommentMd}
      />

      {submit.isError && <ApiErrorMessage error={submit.error} />}

      <div className="flex flex-wrap justify-end gap-2">
        <Button
          size="sm"
          color="warning"
          variant="flat"
          startContent={<PenLine size={14} />}
          isDisabled={!hasComment || busy}
          isLoading={busy && hasComment}
          onPress={() => send(true)}
        >
          Enviar ajuste
        </Button>
        <Button
          size="sm"
          color="success"
          startContent={<CheckCircle2 size={14} />}
          isDisabled={hasComment || busy}
          isLoading={busy && !hasComment}
          onPress={() => send(false)}
        >
          Aprobar y ejecutar
        </Button>
      </div>
    </div>
  );
}

// ─── Feature ────────────────────────────────────────────────────────────────

type FeatureModal =
  | null
  | { kind: "merge"; job: FeatureJob }
  | { kind: "requeue"; job: FeatureJob };

function FeatureResolutionActions(
  { pipeline, onClose }: { pipeline: PlanPipelineState; onClose?: () => void },
) {
  const [modal, setModal] = useState<FeatureModal>(null);
  const closeNested = useCallback(() => setModal(null), []);

  const { data: job, isLoading, error } = useQuery({
    queryKey: ["getFeatureJob", pipeline.job_id],
    queryFn: async () =>
      (
        await mcp.get<FeatureJob>(
          `/api/management/feature_jobs/${pipeline.job_id}`,
        )
      ).data,
    refetchInterval: (q) => pollFor(q.state.data?.status),
  });

  const handleNestedSuccess = useCallback(() => {
    setModal(null);
    onClose?.();
  }, [onClose]);

  return (
    <>
      <ActionsSurface
        title={`Feature · job #${pipeline.job_id}`}
        statusColor={featureJobStatusColor(job?.status ?? pipeline.job_status)}
        statusLabel={featureJobStatusLabel(job?.status ?? pipeline.job_status)}
      >
        {isLoading && <Spinner size="sm" label="Cargando job…" />}
        {error && <ApiErrorMessage error={error} />}
        {job?.status === "awaiting_answers" && (
          <FeatureAnswerInline job={job} onSent={onClose} />
        )}
        {(job?.status === "ready_review" || job?.status === "awaiting_merge") && (
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              size="sm"
              color="success"
              startContent={<GitMerge size={14} />}
              onPress={() => setModal({ kind: "merge", job })}
            >
              Aprobar merge
            </Button>
          </div>
        )}
        {(job?.status === "need_human" || job?.status === "failed") && (
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              size="sm"
              color="warning"
              startContent={<RotateCw size={14} />}
              onPress={() => setModal({ kind: "requeue", job })}
            >
              Reintentar
            </Button>
          </div>
        )}
        {job && !ACTIONABLE_FEATURE.has(job.status) && (
          <p className="text-xs text-default-500">
            No hay acción pendiente sobre este feature desde acá.
          </p>
        )}
      </ActionsSurface>

      {/* Merge y requeue mantienen el modal anidado porque son acciones más
          destructivas y sus forms muestran contexto adicional (veredictos,
          error trace) que satura la tab si van inline. */}
      <Modal
        isOpen={modal !== null}
        onClose={closeNested}
        size="3xl"
        scrollBehavior="inside"
      >
        <ModalContent className="h-[85vh] flex flex-col overflow-hidden">
          {modal?.kind === "merge" && (
            <FeatureApproveMergeForm
              job={modal.job}
              onSuccess={handleNestedSuccess}
              onCancel={closeNested}
            />
          )}
          {modal?.kind === "requeue" && (
            <FeatureRequeueForm
              job={modal.job}
              onSuccess={handleNestedSuccess}
              onCancel={closeNested}
            />
          )}
        </ModalContent>
      </Modal>
    </>
  );
}

const ACTIONABLE_FEATURE = new Set([
  "awaiting_answers", "ready_review", "awaiting_merge", "need_human", "failed",
]);

function FeatureAnswerInline(
  { job, onSent }: { job: FeatureJob; onSent?: () => void },
) {
  const answer = useAnswerFeatureJob(job);
  const send = (text: string) => answer.mutate(text, { onSuccess: onSent });

  return (
    <AnswerInline
      title="Contestar al executor"
      questionsMd={job.questions_md}
      description="Retoma la MISMA sesión del executor (+1 round). Podés dejar preguntas sin responder — se re-preguntan la próxima ronda."
      isPending={answer.isPending}
      isError={answer.isError}
      error={answer.error}
      onSend={send}
    />
  );
}

// ─── Answer inline compartido ──────────────────────────────────────────────

interface AnswerInlineProps {
  title: string;
  questionsMd: string | null | undefined;
  description: string;
  isPending: boolean;
  isError: boolean;
  error: unknown;
  onSend: (text: string) => void;
}

/** N textareas cuando el parser detecta preguntas discretas (≥2), o 1 sola
 *  cuando el `questions_md` es prosa suelta / lista de 1 / vacía. En modo
 *  estructurado, respuestas parciales están permitidas: se envían sólo las
 *  no vacías y las restantes se re-preguntan en la próxima ronda. */
function AnswerInline(
  {
    title, questionsMd, description,
    isPending, isError, error, onSend,
  }: AnswerInlineProps,
) {
  const questions: ParsedQuestion[] = useMemo(
    () => parseDesignQuestions(questionsMd),
    [questionsMd],
  );
  const isStructured = questions.length > 0;

  const [structured, setStructured] = useState<string[]>([]);
  const [blob, setBlob] = useState("");

  const answers = useMemo(() => {
    if (!isStructured) return structured;
    if (structured.length === questions.length) return structured;
    return questions.map((_, i) => structured[i] ?? "");
  }, [isStructured, questions, structured]);

  const composed = isStructured
    ? composeStructuredAnswers(questions, answers)
    : blob;

  const answeredCount = isStructured
    ? answers.filter((a) => a.trim().length > 0).length
    : (blob.trim().length > 0 ? 1 : 0);

  const canSubmit = composed.trim().length > 0 && !isPending;

  const setStructuredAt = (i: number, v: string) => {
    setStructured((prev) => {
      const next = prev.length === questions.length
        ? [...prev]
        : questions.map((_, k) => prev[k] ?? "");
      next[i] = v;
      return next;
    });
  };

  return (
    <div className="space-y-3">
      <h4 className="text-sm font-semibold text-foreground">{title}</h4>

      {isStructured ? (
        <ol className="space-y-3">
          {questions.map((q, i) => (
            <li
              key={q.id}
              className="rounded-md border border-default-200 bg-default-50 p-3 space-y-2"
            >
              <div className="text-xs text-default-700">
                <MarkdownView source={q.text} />
              </div>
              <Textarea
                size="sm"
                variant="bordered"
                label={`Respuesta ${i + 1}`}
                placeholder="Markdown libre"
                minRows={2}
                value={answers[i] ?? ""}
                onValueChange={(v) => setStructuredAt(i, v)}
              />
            </li>
          ))}
        </ol>
      ) : (
        <>
          {questionsMd?.trim() && (
            <div className="bg-warning-50 border border-warning-200 rounded-md p-3">
              <p className="text-xs font-semibold text-warning-700 uppercase mb-1">
                Preguntas abiertas
              </p>
              <p className="text-xs text-warning-700 whitespace-pre-wrap">
                {questionsMd}
              </p>
            </div>
          )}
          <Textarea
            size="sm"
            variant="bordered"
            label="Tu respuesta"
            placeholder="Markdown libre"
            minRows={5}
            isRequired
            value={blob}
            onValueChange={setBlob}
          />
        </>
      )}

      <p className="text-xs text-default-500">{description}</p>

      {isError && <ApiErrorMessage error={error} />}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-default-500">
          {isStructured
            ? `${answeredCount} de ${questions.length} respondidas`
            : (answeredCount === 1 ? "Lista para enviar" : "Vacía")}
        </span>
        <Button
          size="sm"
          color="primary"
          startContent={<MessageSquare size={14} />}
          isDisabled={!canSubmit}
          isLoading={isPending}
          onPress={() => onSend(composed)}
        >
          Enviar respuestas
        </Button>
      </div>
    </div>
  );
}

// ─── Auxiliares ────────────────────────────────────────────────────────────

interface ActionsSurfaceProps {
  title: string;
  statusColor:
    | "default" | "primary" | "secondary" | "success" | "warning" | "danger";
  statusLabel: string;
  children: React.ReactNode;
}

function ActionsSurface(
  { title, statusColor, statusLabel, children }: ActionsSurfaceProps,
) {
  return (
    <section className="rounded-md border border-default-200 p-3 md:p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-foreground">{title}</span>
        <Chip size="sm" variant="flat" color={statusColor}>{statusLabel}</Chip>
      </div>
      {children}
    </section>
  );
}

function InfoNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-default-100 border border-default-200 rounded-md p-3 flex gap-2">
      <Info size={14} className="text-default-500 shrink-0 mt-0.5" />
      <div className="text-xs text-default-600 space-y-1">{children}</div>
    </div>
  );
}

function StageInfoBanner({ pipeline }: { pipeline: PlanPipelineState }) {
  return (
    <div className="rounded-md border border-default-200 p-3 flex items-center gap-2">
      <Info size={16} className="text-default-500 shrink-0" />
      <p className="text-xs text-default-600">
        Pipeline en stage <code>{pipeline.stage ?? "desconocido"}</code> ·
        job #{pipeline.job_id} · status{" "}
        <code>{pipeline.job_status}</code>. Sin acción humana disponible desde
        acá.
      </p>
    </div>
  );
}

/** Poll de 3s mientras el worker está corriendo o encolado — permite ver el
 *  bloque mutar de estado sin cerrar/abrir el modal. */
function pollFor(status: string | undefined): number | false {
  if (status === "running" || status === "queued" || status === "verifying") {
    return 3000;
  }
  return false;
}
