import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Textarea } from "@heroui/input";
import { CheckCircle2, ChevronDown, ChevronRight, Play, User } from "lucide-react";
import { useMemo, useState } from "react";
import type { PipelineQuestion } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { MarkdownView } from "../../../components/MarkdownView";
import {
  useAnswerDesignQuestion,
  useResumeDesignQuestions,
} from "../hooks/useDesignJobMutations";
import {
  useAnswerFeatureQuestion,
  useResumeFeatureQuestions,
} from "../hooks/useFeatureJobMutations";
import {
  composeStructuredAnswers,
  parseDesignQuestions,
} from "../utils/parseQuestions";

export type StructuredAnswerKind = "design" | "feature";

export interface StructuredAnswerJobRef {
  id: number;
  plan_id: number;
}

export interface StructuredAnswerBlockProps {
  kind: StructuredAnswerKind;
  job: StructuredAnswerJobRef;
  questions: PipelineQuestion[];
  /** `true` cuando el caller ya validó que el usuario puede responder (status
   *  del job = `awaiting_answers` y `permissions.can_answer=true`). Cuando es
   *  `false`, el bloque degrada a read-only con las respuestas ya persistidas. */
  interactive: boolean;
  /** Callback opcional cuando el resume se ejecutó con éxito — típico caso: el
   *  caller cierra el modal / rota a otra vista. El invalidate del query lo
   *  hace el hook por su cuenta. */
  onResumed?: () => void;
}

/** Bloque de respuesta al ping-pong del pipeline (FR MCP #2111). Renderiza N
 *  cards (una por `PipelineQuestion`) con prompt + context colapsable + textarea
 *  + botón "Guardar respuesta" per-question. Al final, botón "Retomar sesión"
 *  que dispara el resume explícito.
 *
 *  Reemplaza al flujo blob de `AnswerQuestionsInline` cuando el job trae
 *  `questions[]` — el caller elige cuál renderizar según haya `questions`. */
export function StructuredAnswerBlock({
  kind, job, questions, interactive, onResumed,
}: StructuredAnswerBlockProps) {
  const answerDesign = useAnswerDesignQuestion(job);
  const answerFeature = useAnswerFeatureQuestion(job);
  const resumeDesign = useResumeDesignQuestions(job);
  const resumeFeature = useResumeFeatureQuestions(job);
  const answerHook = kind === "design" ? answerDesign : answerFeature;
  const resumeHook = kind === "design" ? resumeDesign : resumeFeature;

  const answeredCount = questions.filter((q) => q.status === "answered").length;
  const skippedCount = questions.filter((q) => q.status === "skipped").length;
  const openCount = questions.length - answeredCount - skippedCount;
  const allAnswered = openCount === 0 && answeredCount > 0;
  const someAnswered = answeredCount > 0;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-default-600">
        <span>
          {answeredCount} de {questions.length} respondidas
          {skippedCount > 0 && ` · ${skippedCount} salteadas`}
        </span>
      </div>

      <ol className="space-y-3">
        {questions.map((q, i) => (
          <QuestionCard
            key={q.id}
            question={q}
            index={i}
            interactive={interactive}
            isPending={answerHook.isPending}
            onSubmit={(answerMd) =>
              answerHook.mutate(
                { questionId: q.id, answerMd },
                {
                  onSuccess: () => {
                    // El invalidate del hook re-fetchea el job → nueva `questions[]`
                    // llega con `answer_md` poblado y `status='answered'`, lo que
                    // colapsa esta card automáticamente.
                  },
                },
              )
            }
          />
        ))}
      </ol>

      {answerHook.isError && <ApiErrorMessage error={answerHook.error} />}
      {resumeHook.isError && <ApiErrorMessage error={resumeHook.error} />}

      {interactive && someAnswered && (
        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <span className="text-xs text-default-500 mr-auto">
            {allAnswered
              ? "Todas las preguntas respondidas — el worker retoma con esta info."
              : `Retomar ahora saltea ${openCount} pregunta(s) — se re-preguntan en la próxima ronda.`}
          </span>
          <Button
            size="sm"
            color="primary"
            startContent={<Play size={14} />}
            isLoading={resumeHook.isPending}
            isDisabled={resumeHook.isPending}
            onPress={() =>
              resumeHook.mutate(undefined, {
                onSuccess: () => onResumed?.(),
              })
            }
          >
            Retomar sesión
          </Button>
        </div>
      )}
    </div>
  );
}

interface QuestionCardProps {
  question: PipelineQuestion;
  index: number;
  interactive: boolean;
  isPending: boolean;
  onSubmit: (answerMd: string) => void;
}

/** Card por pregunta. En `open` renderiza prompt + context colapsable + textarea
 *  + botón. En `answered` renderiza prompt + respuesta guardada (readonly).
 *
 *  Modo split (workaround Fase 1 mientras Fase 2 BE está bloqueada, plan #2134):
 *  cuando la pregunta viene `synthetic=true` con el blob del LLM y el parser
 *  heurístico detecta ≥2 sub-preguntas dentro de `prompt_md`, renderizamos N
 *  textareas locales y al submit concatenamos las N respuestas en un único
 *  `answer_md` que se manda como respuesta de esta pregunta única. El server
 *  sigue viendo 1 sola pregunta answered — sin cambios BE. */
function QuestionCard({
  question: q, index, interactive, isPending, onSubmit,
}: QuestionCardProps) {
  const [draft, setDraft] = useState("");
  const [splitDrafts, setSplitDrafts] = useState<string[]>([]);
  const [contextOpen, setContextOpen] = useState(false);

  const isAnswered = q.status === "answered";
  const isSkipped = q.status === "skipped";
  const hasContext = (q.context_md?.trim().length ?? 0) > 0;
  const showTextarea = interactive && q.status === "open";

  const splitCandidates = useMemo(() => {
    if (!showTextarea || !q.synthetic) return [];
    return parseDesignQuestions(q.prompt_md);
  }, [showTextarea, q.synthetic, q.prompt_md]);
  const isSplit = splitCandidates.length >= 2;

  const setSplitDraftAt = (i: number, v: string) =>
    setSplitDrafts((prev) => {
      const next = prev.length === splitCandidates.length
        ? [...prev]
        : splitCandidates.map((_, k) => prev[k] ?? "");
      next[i] = v;
      return next;
    });

  const splitAnswered = splitDrafts.filter((d) => d?.trim().length > 0).length;
  const canSubmit = isSplit
    ? splitAnswered > 0 && !isPending
    : draft.trim().length > 0 && !isPending;

  const submit = () => {
    if (isSplit) {
      const composed = composeStructuredAnswers(splitCandidates, splitDrafts);
      if (composed) onSubmit(composed);
    } else {
      onSubmit(draft);
    }
  };

  return (
    <li className="rounded-md border border-default-200 bg-default-50 p-3 space-y-2">
      <div className="flex items-center gap-2 flex-wrap text-xs">
        <span className="font-semibold text-default-700">
          Pregunta {index + 1}
        </span>
        {isAnswered && (
          <Chip size="sm" color="success" variant="flat" startContent={<CheckCircle2 size={12} />}>
            Respondida
          </Chip>
        )}
        {isSkipped && (
          <Chip size="sm" color="warning" variant="flat">
            Salteada
          </Chip>
        )}
        {!q.synthetic && q.kind !== "clarification" && (
          <Chip size="sm" variant="flat">{q.kind}</Chip>
        )}
        {q.validator_key && (
          <Chip size="sm" variant="flat" color="secondary">
            {q.validator_key}
          </Chip>
        )}
        {isSplit && (
          <Chip size="sm" variant="flat" color="warning">
            {splitCandidates.length} sub-preguntas
          </Chip>
        )}
        <span className="text-default-400 ml-auto">round {q.round}</span>
      </div>

      {!isSplit && (
        <div className="text-sm text-default-800">
          <MarkdownView source={q.prompt_md} />
        </div>
      )}

      {hasContext && (
        <details
          className="rounded-md border border-default-200 bg-content1"
          open={contextOpen}
          onToggle={(e) => setContextOpen((e.target as HTMLDetailsElement).open)}
        >
          <summary className="cursor-pointer px-2 py-1.5 text-xs text-default-600 flex items-center gap-1 select-none">
            {contextOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            Contexto del validator
          </summary>
          <div className="px-3 py-2 border-t border-default-200 text-xs text-default-700">
            <MarkdownView source={q.context_md ?? ""} enhanceCode />
          </div>
        </details>
      )}

      {isAnswered && q.answer_md && (
        <div className="rounded-md border border-success-200 bg-success-50 p-2 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] text-success-700">
            <User size={11} />
            {q.answered_at
              ? `Respondida ${new Date(q.answered_at).toLocaleString()}`
              : "Respondida"}
          </div>
          <div className="text-xs text-success-800 whitespace-pre-wrap">
            {q.answer_md}
          </div>
        </div>
      )}

      {showTextarea && isSplit && (
        <div className="space-y-3">
          <ol className="space-y-2">
            {splitCandidates.map((sq, i) => (
              <li
                key={sq.id}
                className="rounded-md border border-default-200 bg-content1 p-2 space-y-2"
              >
                <div className="text-xs text-default-700">
                  <MarkdownView source={sq.text} />
                </div>
                <Textarea
                  size="sm"
                  variant="bordered"
                  label={`Respuesta ${i + 1}`}
                  placeholder="Markdown libre"
                  minRows={2}
                  value={splitDrafts[i] ?? ""}
                  onValueChange={(v) => setSplitDraftAt(i, v)}
                />
              </li>
            ))}
          </ol>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-default-500">
              {splitAnswered} de {splitCandidates.length} respondidas — se envían
              concatenadas como una única respuesta al worker.
            </span>
            <Button
              size="sm"
              color="primary"
              isDisabled={!canSubmit}
              isLoading={isPending}
              onPress={submit}
            >
              Guardar respuestas
            </Button>
          </div>
        </div>
      )}

      {showTextarea && !isSplit && (
        <div className="space-y-2">
          <Textarea
            size="sm"
            variant="bordered"
            placeholder="Tu respuesta (markdown)…"
            minRows={2}
            value={draft}
            onValueChange={setDraft}
          />
          <div className="flex justify-end">
            <Button
              size="sm"
              color="primary"
              isDisabled={!canSubmit}
              isLoading={isPending}
              onPress={submit}
            >
              Guardar respuesta
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}
