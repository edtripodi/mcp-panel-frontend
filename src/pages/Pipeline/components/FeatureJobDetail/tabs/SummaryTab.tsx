import { Tooltip } from "@heroui/tooltip";
import {
  AlertTriangle, GitBranch, GitCommitHorizontal, GitPullRequestArrow,
} from "lucide-react";
import type { FeatureJob } from "../../../../../api/types";
import { MarkdownView } from "../../../../../components/MarkdownView";
import {
  featureVerdictColor, featureVerdictKeyLabel, featureVerdictLabel,
} from "../../../../../api/labels";
import { latestVerdicts } from "../../../utils/featureVerdicts";
import { humanizeValidatorHeadings } from "../../../utils/humanizeValidatorHeadings";
import { verdictCounts } from "../../../utils/verdictCounts";
import { JobPlanSummary } from "../../JobPlanSummary";
import { PipelineTraceability } from "../../PipelineTraceability";

export interface SummaryTabProps {
  job: FeatureJob;
  onOpenPlan?: (planId: number) => void;
  onSelectVerdict: (validatorKey: string) => void;
}

/** Vista resumen — feature-parity con el detalle previo pero en grid 12-col
 *  compacto para caber sin scroll en xl. Se compone de:
 *  - `JobPlanSummary` + `PipelineTraceability` (span-12) en la fila superior.
 *  - Strip de verdict chips (span-8) + git/error card (span-4) en la del medio.
 *  - `questions_md` (span-12) cerca del CTA "Contestar preguntas" del footer. */
export function SummaryTab({ job, onOpenPlan, onSelectVerdict }: SummaryTabProps) {
  const verdicts = latestVerdicts(job.verdicts);
  const shortSha = job.result_commit ? job.result_commit.slice(0, 12) : null;
  const lastError = job.last_error?.trim();
  const questions = job.questions_md?.trim();

  return (
    <div className="h-full min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
      <JobPlanSummary
        planId={job.plan_id}
        planTitleFallback={job.plan_title}
        onOpenPlan={onOpenPlan}
      />
      <PipelineTraceability planId={job.plan_id} />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <section className="xl:col-span-8 space-y-2">
          <p className="text-xs font-semibold text-default-500 uppercase">
            Veredictos de verificación
          </p>
          {verdicts.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {verdicts.map((v) => {
                const counts = verdictCounts(v);
                const badge = counts.callsFailed > 0
                  ? `${counts.callsFailed}/${counts.calls} calls`
                  : counts.calls > 0
                  ? `${counts.calls} calls`
                  : counts.hallazgos > 0
                  ? `${counts.hallazgos} findings`
                  : null;
                const tooltipParts = [
                  `${featureVerdictKeyLabel(v.validator_key)}: ${featureVerdictLabel(v.state)}`,
                  v.detail?.trim() || null,
                  badge ? `↳ ${badge}` : null,
                  "Click: abrir en Verificación",
                ].filter((p): p is string => !!p);
                return (
                  <Tooltip
                    key={v.validator_key}
                    content={tooltipParts.join("\n")}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectVerdict(v.validator_key)}
                      className={
                        "inline-flex items-center gap-1.5 px-2 py-1 rounded-full "
                        + "text-xs font-medium border transition hover:brightness-95 "
                        + colorClassesFor(v.state)
                      }
                      aria-label={
                        `Abrir verificación de ${featureVerdictKeyLabel(v.validator_key)}`
                      }
                    >
                      <span>{featureVerdictKeyLabel(v.validator_key)}</span>
                      <span className="opacity-70">
                        · {featureVerdictLabel(v.state)}
                      </span>
                      {badge && (
                        <span className="opacity-70 font-mono">· {badge}</span>
                      )}
                    </button>
                  </Tooltip>
                );
              })}
            </div>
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
                <Tooltip content={job.result_commit ?? ""}>
                  <div className="flex items-center gap-1.5 text-default-700">
                    <GitCommitHorizontal size={12} className="text-default-400" />
                    <code className="truncate">{shortSha}</code>
                  </div>
                </Tooltip>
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

      {questions && (
        <section className="bg-warning-50 border border-warning-200 rounded-md p-3 space-y-2">
          <p className="text-xs font-semibold text-warning-700 uppercase flex items-center gap-1">
            <GitPullRequestArrow size={12} /> Preguntas del executor
          </p>
          <MarkdownView
            source={humanizeValidatorHeadings(questions)}
            enhanceCode
          />
        </section>
      )}
    </div>
  );
}

/** Clases visuales para el chip clickeable del strip. Reproducimos la
 *  semántica de `featureVerdictColor` con clases estáticas (Tailwind purge). */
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
