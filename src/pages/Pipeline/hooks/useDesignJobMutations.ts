import { useMutation, useQueryClient } from "@tanstack/react-query";
import { mcp } from "../../../api/managementClient";
import type {
  DesignJob,
  PostDesignAnswerResponse,
  PostDesignApproveResponse,
} from "../../../api/types";

type DesignJobRef = Pick<DesignJob, "id" | "plan_id">;

function invalidateDesignQueries(
  qc: ReturnType<typeof useQueryClient>,
  job: DesignJobRef,
) {
  qc.invalidateQueries({ queryKey: ["getListarDesignJobs"] });
  qc.invalidateQueries({ queryKey: ["getDesignJob", job.id] });
  qc.invalidateQueries({ queryKey: ["getListarPlanEvents"] });
  qc.invalidateQueries({ queryKey: ["getFeatureFlow", job.plan_id] });
  qc.invalidateQueries({ queryKey: ["getPlan", job.plan_id] });
  qc.invalidateQueries({ queryKey: ["getListarPlans"] });
}

/** Contesta al designer. Consumido por el `AnswerQuestionsInline` inline
 *  del `DesignJobDetail` y por el `AnswerInlineBlock` del PlanResolutionActions
 *  — un solo lugar que centraliza el POST + los invalidates. Callers pueden
 *  pasar su propio `onSuccess` en `mutate`; react-query lo ejecuta después
 *  del interno del hook. */
export function useAnswerDesignJob(job: DesignJobRef) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (answersMd: string) =>
      (
        await mcp.post<PostDesignAnswerResponse>(
          `/api/management/design_jobs/${job.id}/answer`,
          { answers_md: answersMd.trim() },
        )
      ).data,
    onSuccess: () => invalidateDesignQueries(qc, job),
  });
}

/** Aprueba o devuelve el diseño. `withComment=true` → re-encola al designer;
 *  `false` → aprueba y dispara el executor. */
export function useApproveDesignJob(job: DesignJobRef) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (opts: { commentMd: string; withComment: boolean }) => {
      const body: Record<string, unknown> = {};
      if (opts.withComment) body.comment_md = opts.commentMd.trim();
      return (
        await mcp.post<PostDesignApproveResponse>(
          `/api/management/design_jobs/${job.id}/approve`,
          body,
        )
      ).data;
    },
    onSuccess: () => {
      invalidateDesignQueries(qc, job);
      qc.invalidateQueries({ queryKey: ["getListarFeatureJobs"] });
    },
  });
}
