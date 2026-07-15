import { useCallback, useEffect, useMemo, useState } from "react";
import {
  composeStructuredAnswers,
  parseDesignQuestions,
  type ParsedQuestion,
} from "./parseQuestions";

export type AnswerDraftKind = "design" | "feature";

export interface AnswerDraft {
  questions: ParsedQuestion[];
  /** `true` cuando el parser detectó ≥2 preguntas discretas. */
  isStructured: boolean;
  /** Un slot por pregunta (padded a `questions.length`) cuando estructurado.
   *  Vacío cuando `!isStructured`. */
  structured: string[];
  /** Textarea único cuando `!isStructured`. */
  blob: string;
  setStructuredAt: (index: number, value: string) => void;
  setBlob: (value: string) => void;
  /** String final para el endpoint `/answer` — concatenación pregunta-respuesta
   *  cuando estructurado, o `blob` tal cual cuando no. */
  composed: string;
  /** Preguntas con respuesta no vacía. Sólo tiene sentido en modo estructurado
   *  para el contador "X de N respondidas". En modo blob es `0` o `1`. */
  answeredCount: number;
  canSubmit: boolean;
  /** Limpia state + localStorage. Llamar en `onSuccess` del mutation. */
  reset: () => void;
}

const STORAGE_PREFIX = "mcp-panel:answer-draft";

function storageKeyFor(kind: AnswerDraftKind, jobId: number): string {
  return `${STORAGE_PREFIX}:${kind}:${jobId}`;
}

interface PersistedDraft {
  structured?: string[];
  blob?: string;
}

function loadDraft(key: string): PersistedDraft {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as PersistedDraft;
    return {
      structured: Array.isArray(parsed.structured) ? parsed.structured : undefined,
      blob: typeof parsed.blob === "string" ? parsed.blob : undefined,
    };
  } catch {
    return {};
  }
}

function saveDraft(key: string, draft: PersistedDraft): void {
  try {
    const hasContent = (draft.structured?.some((s) => s.length > 0)
      || (draft.blob?.length ?? 0) > 0);
    if (!hasContent) {
      localStorage.removeItem(key);
      return;
    }
    localStorage.setItem(key, JSON.stringify(draft));
  } catch {
    // Storage lleno / bloqueado — el draft simplemente no persiste, la UX
    // sigue andando en memoria.
  }
}

/** State del borrador de respuesta a un job del pipeline (`design` o
 *  `feature`) con persistencia por `(kind, jobId)` en `localStorage`.
 *  Consumido por `AnswerQuestionsInline` y por los sitios que renderizan el
 *  botón de submit. El draft sobrevive a cerrar/reabrir el modal del mismo
 *  job y se limpia al llamar `reset()` (típicamente en `onSuccess` del
 *  mutation). */
export function useAnswerDraft(
  kind: AnswerDraftKind,
  jobId: number,
  questionsMd: string | null | undefined,
): AnswerDraft {
  const storageKey = storageKeyFor(kind, jobId);

  const questions = useMemo(
    () => parseDesignQuestions(questionsMd),
    [questionsMd],
  );
  const isStructured = questions.length > 0;

  const [structured, setStructured] = useState<string[]>(
    () => loadDraft(storageKey).structured ?? [],
  );
  const [blob, setBlob] = useState<string>(
    () => loadDraft(storageKey).blob ?? "",
  );

  useEffect(() => {
    saveDraft(storageKey, { structured, blob });
  }, [storageKey, structured, blob]);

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

  const canSubmit = composed.trim().length > 0;

  const setStructuredAt = useCallback((index: number, value: string) => {
    setStructured((prev) => {
      const next = prev.length === questions.length
        ? [...prev]
        : questions.map((_, k) => prev[k] ?? "");
      next[index] = value;
      return next;
    });
  }, [questions]);

  const reset = useCallback(() => {
    setStructured([]);
    setBlob("");
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // idem saveDraft — best effort.
    }
  }, [storageKey]);

  return {
    questions,
    isStructured,
    structured: answers,
    blob,
    setStructuredAt,
    setBlob,
    composed,
    answeredCount,
    canSubmit,
    reset,
  };
}
