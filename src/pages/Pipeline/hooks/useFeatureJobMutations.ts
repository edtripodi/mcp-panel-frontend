import { useMutation, useQueryClient } from "@tanstack/react-query";
import { mcp } from "../../../api/managementClient";
import type {
  FeatureJob,
  PostFeatureAnswerResponse,
  PostQuestionAnswerResponse,
  PostQuestionResumeResponse,
} from "../../../api/types";

type FeatureJobRef = Pick<FeatureJob, "id" | "plan_id">;

function invalidateFeatureQueries(
  qc: ReturnType<typeof useQueryClient>,
  job: FeatureJobRef,
) {
  qc.invalidateQueries({ queryKey: ["getListarFeatureJobs"] });
  qc.invalidateQueries({ queryKey: ["getFeatureJob", job.id] });
  qc.invalidateQueries({ queryKey: ["getListarPlanEvents"] });
  qc.invalidateQueries({ queryKey: ["getFeatureFlow", job.plan_id] });
  qc.invalidateQueries({ queryKey: ["getPlan", job.plan_id] });
  qc.invalidateQueries({ queryKey: ["getListarPlans"] });
}

/** Contesta al executor. Consumido por el `AnswerQuestionsInline` inline
 *  del `FeatureJobDetail/tabs/SummaryTab` y por el `AnswerInlineBlock` del
 *  PlanResolutionActions. */
export function useAnswerFeatureJob(job: FeatureJobRef) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (answersMd: string) =>
      (
        await mcp.post<PostFeatureAnswerResponse>(
          `/api/management/feature_jobs/${job.id}/answer`,
          { answers_md: answersMd.trim() },
        )
      ).data,
    onSuccess: () => invalidateFeatureQueries(qc, job),
  });
}

/** Responde UNA pregunta estructurada del executor (FR MCP #2111). NO dispara
 *  el resume — solo marca esa pregunta como `answered`. La respuesta incluye
 *  `all_answered` para saber cuándo ofrecer el botón "Retomar sesión". */
export function useAnswerFeatureQuestion(job: FeatureJobRef) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (opts: { questionId: number; answerMd: string }) =>
      (
        await mcp.post<PostQuestionAnswerResponse>(
          `/api/management/feature_jobs/${job.id}/questions/${opts.questionId}/answer`,
          { answer_md: opts.answerMd.trim() },
        )
      ).data,
    onSuccess: () => invalidateFeatureQueries(qc, job),
  });
}

/** Retoma la sesión del executor con las preguntas ya respondidas (FR MCP
 *  #2111). Las preguntas `open` se saltean y se re-preguntan en la próxima
 *  ronda. */
export function useResumeFeatureQuestions(job: FeatureJobRef) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () =>
      (
        await mcp.post<PostQuestionResumeResponse>(
          `/api/management/feature_jobs/${job.id}/questions/resume`,
          {},
        )
      ).data,
    onSuccess: () => invalidateFeatureQueries(qc, job),
  });
}
