import { Textarea } from "@heroui/input";
import { MarkdownView } from "../../../components/MarkdownView";
import type { AnswerDraft } from "../utils/useAnswerDraft";

export interface AnswerQuestionsInlineProps {
  draft: AnswerDraft;
  /** Placeholder del textarea único cuando el parser no detecta preguntas
   *  discretas y cae al modo blob. */
  fallbackPlaceholder?: string;
  /** Descripción debajo del textarea único (contexto para el usuario sobre
   *  qué hace el worker con su respuesta). */
  fallbackDescription?: string;
  /** Markdown ya humanizado de `questions_md` (via `humanizeValidatorHeadings`)
   *  para mostrar como contexto en el modo blob. En modo estructurado se
   *  ignora — cada `q.text` ya trae su chunk propio. */
  humanizedQuestionsMd?: string | null;
}

/** Renderiza los inputs de respuesta a un pipeline job.
 *  - `isStructured` → `<ol>` de N cards (markdown de la pregunta + textarea).
 *  - fallback → markdown del blob completo + un único textarea.
 *
 *  No incluye chrome externo (wrapper warning, header, botón submit): el
 *  caller decide dónde vive. Consumido por `DesignJobDetail`,
 *  `FeatureJobDetail/tabs/SummaryTab` y `PlanResolutionActions.AnswerInline`. */
export function AnswerQuestionsInline({
  draft,
  fallbackPlaceholder = "Markdown libre",
  fallbackDescription,
  humanizedQuestionsMd,
}: AnswerQuestionsInlineProps) {
  const { questions, isStructured, structured, blob, setStructuredAt, setBlob } = draft;

  if (isStructured) {
    return (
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
              value={structured[i] ?? ""}
              onValueChange={(v) => setStructuredAt(i, v)}
            />
          </li>
        ))}
      </ol>
    );
  }

  return (
    <div className="rounded-md border border-default-200 bg-default-50 p-3 space-y-2">
      {humanizedQuestionsMd?.trim() && (
        <div className="text-xs text-default-700">
          <MarkdownView source={humanizedQuestionsMd} enhanceCode />
        </div>
      )}
      <Textarea
        size="sm"
        variant="bordered"
        label="Tu respuesta"
        placeholder={fallbackPlaceholder}
        minRows={5}
        isRequired
        value={blob}
        onValueChange={setBlob}
        description={fallbackDescription}
      />
    </div>
  );
}
