import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Tooltip } from "@heroui/tooltip";
import {
  AlertTriangle, ChevronLeft, ChevronRight, GitBranch,
  GitCommitHorizontal, GitPullRequestArrow,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FeatureJob, FeatureVerdictEntry } from "../../../../../api/types";
import { ApiErrorMessage } from "../../../../../components/ApiErrorMessage";
import {
  AppTooltip, CHART_TOOLTIP_CLASSES,
} from "../../../../../components/ChartTooltipCard";
import { MarkdownView } from "../../../../../components/MarkdownView";
import {
  featureVerdictColor, featureVerdictKeyLabel, featureVerdictLabel,
} from "../../../../../api/labels";
import { latestVerdicts } from "../../../utils/featureVerdicts";
import { humanizeValidatorHeadings } from "../../../utils/humanizeValidatorHeadings";
import type { AnswerDraft } from "../../../utils/useAnswerDraft";
import { verdictCounts } from "../../../utils/verdictCounts";
import { AnswerQuestionsInline } from "../../AnswerQuestionsInline";
import { JobPlanSummary } from "../../JobPlanSummary";
import { PipelineTraceability } from "../../PipelineTraceability";
import { StructuredAnswerBlock } from "../../StructuredAnswerBlock";
import { WorkerStatusBlock } from "./WorkerStatusBlock";

export interface SummaryTabProps {
  job: FeatureJob;
  onOpenPlan?: (planId: number) => void;
  onSelectVerdict: (validatorKey: string) => void;
  /** Draft de respuesta owned by el shell. `null` cuando el job no está en
   *  `awaiting_answers` o el detalle corre en `variant="audit"` — la card
   *  amarilla degrada a read-only. El botón de submit vive en el footer del
   *  shell, no acá. Solo se usa en modo legacy (job sin `questions[]`
   *  estructuradas). */
  answerDraft?: AnswerDraft | null;
  /** Error del mutation de answer, para renderizar bajo la card amarilla. */
  answerError?: unknown;
  /** Callback cuando `StructuredAnswerBlock` completó un `resume` exitoso —
   *  típicamente cierra el modal del padre. */
  onResumed?: () => void;
}

/** Vista resumen — feature-parity con el detalle previo pero en grid 12-col
 *  compacto para caber sin scroll en xl. Se compone de:
 *  - `JobPlanSummary` + `PipelineTraceability` (span-12) en la fila superior.
 *  - Strip de verdict chips (span-8) + git/error card (span-4) en la del medio.
 *  - `questions_md` (span-12) cerca del CTA "Contestar preguntas" del footer. */
export function SummaryTab({
  job, onOpenPlan, onSelectVerdict, answerDraft, answerError, onResumed,
}: SummaryTabProps) {
  const verdicts = latestVerdicts(job.verdicts);
  const shortSha = job.result_commit ? job.result_commit.slice(0, 12) : null;
  const lastError = job.last_error?.trim();
  const questions = job.questions_md?.trim();
  const interactive = answerDraft != null;
  const structuredQuestions = job.questions ?? [];
  const hasStructuredQuestions = structuredQuestions.length > 0;

  return (
    <div className="h-full min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
      <JobPlanSummary
        planId={job.plan_id}
        planTitleFallback={job.plan_title}
        onOpenPlan={onOpenPlan}
      />
      <PipelineTraceability planId={job.plan_id} />

      {job.worker && <WorkerStatusBlock worker={job.worker} />}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <section className="xl:col-span-8 space-y-2">
          <p className="text-xs font-semibold text-default-500 uppercase">
            Veredictos de verificación
          </p>
          {verdicts.length > 0 ? (
            <VerdictStrip
              verdicts={verdicts}
              onSelectVerdict={onSelectVerdict}
            />
          ) : (
            <p className="text-sm text-default-400 italic">
              Todavía sin veredictos (el executor no llegó a verificar).
            </p>
          )}
        </section>

        <aside className="xl:col-span-4 space-y-2">
          <p className="text-xs font-semibold text-default-500 uppercase">
            Rama / commit
          </p>
          {job.branch || shortSha ? (
            <div className="rounded-md border border-divider p-2 space-y-1 text-xs">
              {job.branch && (
                <div className="flex items-center gap-1.5 text-default-700">
                  <GitBranch size={12} className="text-default-400" />
                  <code className="truncate">{job.branch}</code>
                </div>
              )}
              {shortSha && (
                <AppTooltip variant="action" title={job.result_commit ?? ""}>
                  <div className="flex items-center gap-1.5 text-default-700">
                    <GitCommitHorizontal size={12} className="text-default-400" />
                    <code className="truncate">{shortSha}</code>
                  </div>
                </AppTooltip>
              )}
            </div>
          ) : (
            <p className="text-xs text-default-400 italic">
              Sin rama todavía.
            </p>
          )}
        </aside>
      </div>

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

      {hasStructuredQuestions ? (
        <section className="bg-warning-50 border border-warning-200 rounded-md p-3 space-y-3">
          <p className="text-xs font-semibold text-warning-700 uppercase flex items-center gap-1">
            <GitPullRequestArrow size={12} /> Preguntas del executor
          </p>
          <StructuredAnswerBlock
            kind="feature"
            job={{ id: job.id, plan_id: job.plan_id }}
            questions={structuredQuestions}
            interactive={interactive}
            onResumed={onResumed}
          />
        </section>
      ) : questions && (
        <section className="bg-warning-50 border border-warning-200 rounded-md p-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-warning-700 uppercase flex items-center gap-1">
              <GitPullRequestArrow size={12} /> Preguntas del executor
            </p>
            {interactive && answerDraft.isStructured && (
              <span className="text-xs text-warning-700">
                {answerDraft.answeredCount} de {answerDraft.questions.length} respondidas
              </span>
            )}
          </div>
          {interactive ? (
            <>
              <AnswerQuestionsInline
                draft={answerDraft}
                humanizedQuestionsMd={humanizeValidatorHeadings(questions)}
                fallbackPlaceholder="Markdown libre. Retoma la MISMA sesión del executor (no arranca de cero)."
                fallbackDescription="El feature-worker suma un round y sigue con tu respuesta. Podés dejar preguntas sin responder — se re-preguntan la próxima ronda."
              />
              {answerError != null && <ApiErrorMessage error={answerError} />}
            </>
          ) : (
            <MarkdownView
              source={humanizeValidatorHeadings(questions)}
              enhanceCode
            />
          )}
        </section>
      )}
    </div>
  );
}

interface VerdictStripProps {
  verdicts: FeatureVerdictEntry[];
  onSelectVerdict: (validatorKey: string) => void;
}

/** Strip horizontal single-row. Si el ancho supera al contenedor, aparecen
 *  flechas laterales y el track se comporta como carrusel (scroll nativo +
 *  snap + scrollbar oculta), siguiendo el patrón de `AutoFeatureCarousel`
 *  de SandboxEmptyState. */
function VerdictStrip({ verdicts, onSelectVerdict }: VerdictStripProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const check = () => setOverflow(el.scrollWidth > el.clientWidth + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [verdicts]);

  const scrollByStep = useCallback((dir: "left" | "right") => {
    const el = containerRef.current;
    if (!el) return;
    const step = Math.max(el.clientWidth * 0.7, 120);
    el.scrollBy({ left: dir === "left" ? -step : step, behavior: "smooth" });
  }, []);

  return (
    <div className="relative">
      <div
        ref={containerRef}
        role="list"
        aria-label={`Veredictos (${verdicts.length})`}
        className={
          "flex flex-nowrap gap-1.5 overflow-x-auto snap-x snap-mandatory "
          + "scroll-smooth [scrollbar-width:none] [-ms-overflow-style:none] "
          + "[&::-webkit-scrollbar]:hidden "
          + (overflow ? "px-8" : "")
        }
      >
        {verdicts.map((v) => (
          <div
            key={v.validator_key}
            role="listitem"
            className="flex-none snap-start"
          >
            <VerdictChip v={v} onSelect={onSelectVerdict} />
          </div>
        ))}
      </div>

      {overflow && (
        <>
          <Button
            isIconOnly
            size="sm"
            variant="flat"
            aria-label="Veredictos anteriores"
            onPress={() => scrollByStep("left")}
            className={
              "absolute left-0 top-1/2 -translate-y-1/2 z-10 "
              + "min-w-7 w-7 h-7 rounded-full bg-content1/80 backdrop-blur-sm "
              + "border border-divider shadow-sm opacity-70 hover:opacity-100"
            }
          >
            <ChevronLeft size={14} />
          </Button>
          <Button
            isIconOnly
            size="sm"
            variant="flat"
            aria-label="Veredictos siguientes"
            onPress={() => scrollByStep("right")}
            className={
              "absolute right-0 top-1/2 -translate-y-1/2 z-10 "
              + "min-w-7 w-7 h-7 rounded-full bg-content1/80 backdrop-blur-sm "
              + "border border-divider shadow-sm opacity-70 hover:opacity-100"
            }
          >
            <ChevronRight size={14} />
          </Button>
        </>
      )}
    </div>
  );
}

interface VerdictChipProps {
  v: FeatureVerdictEntry;
  onSelect: (validatorKey: string) => void;
}

function VerdictChip({ v, onSelect }: VerdictChipProps) {
  const counts = verdictCounts(v);
  const badge = counts.callsFailed > 0
    ? `${counts.callsFailed}/${counts.calls} calls fallidas`
    : counts.calls > 0
    ? `${counts.calls} calls OK`
    : counts.hallazgos > 0
    ? `${counts.hallazgos} hallazgos`
    : counts.conventionsFailed > 0
    ? `${counts.conventionsFailed} convenciones incumplidas`
    : counts.blastAffected > 0
    ? `${counts.blastAffected} afectados por blast`
    : counts.tests > 0
    ? `${counts.tests} tests`
    : null;
  const detail = v.detail?.trim();
  const keyLabel = featureVerdictKeyLabel(v.validator_key);
  const stateLabel = featureVerdictLabel(v.state);
  const color = featureVerdictColor(v.state);

  return (
    <Tooltip
      classNames={CHART_TOOLTIP_CLASSES}
      placement="top"
      delay={150}
      closeDelay={0}
      content={
        <div className="max-w-xs min-w-[220px] p-1 space-y-2">
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-divider">
            <span className="text-sm font-semibold text-default-800">
              {keyLabel}
            </span>
            <Chip size="sm" color={color} variant="flat">
              {stateLabel}
            </Chip>
          </div>
          {detail && (
            <p className="text-xs text-default-600 whitespace-pre-wrap break-words">
              {detail}
            </p>
          )}
          {badge && (
            <p className="text-xs text-default-500 font-mono">↳ {badge}</p>
          )}
          <p className="text-[10px] text-default-400 italic pt-0.5">
            Click para abrir en Verificación
          </p>
        </div>
      }
    >
      <button
        type="button"
        onClick={() => onSelect(v.validator_key)}
        className={
          "inline-flex items-center gap-1.5 px-2 py-1 rounded-full "
          + "text-xs font-medium border transition hover:brightness-95 "
          + "whitespace-nowrap "
          + colorClassesFor(v.state)
        }
        aria-label={`Abrir verificación de ${keyLabel} (${stateLabel})`}
      >
        <span>{keyLabel}</span>
        <span className="opacity-70">· {stateLabel}</span>
      </button>
    </Tooltip>
  );
}

function colorClassesFor(state: string | null | undefined): string {
  const color = featureVerdictColor(state);
  switch (color) {
    case "success":
      return "bg-success-50 border-success-200 text-success-800";
    case "warning":
      return "bg-warning-50 border-warning-200 text-warning-800";
    case "danger":
      return "bg-danger-50 border-danger-200 text-danger-800";
    default:
      return "bg-default-100 border-default-200 text-default-800";
  }
}
