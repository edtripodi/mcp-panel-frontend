import { useMutation, useQueryClient } from "@tanstack/react-query";
import { mcp } from "../../../api/managementClient";
import type {
  FeatureJob,
  PostFeatureAnswerResponse,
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
