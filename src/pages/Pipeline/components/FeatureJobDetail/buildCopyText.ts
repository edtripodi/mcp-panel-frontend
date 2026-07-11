import {
  featureJobStatusLabel, featureVerdictKeyLabel, featureVerdictLabel,
} from "../../../../api/labels";
import type { FeatureJob } from "../../../../api/types";
import { latestVerdicts } from "../../utils/featureVerdicts";
import { durationSeconds, formatShortDuration } from "../../utils/jobTiming";

/** Snapshot del detalle en formato markdown para el `CopyButton` del header.
 *  Idéntico al del componente monolítico previo — la fuente del contenido no
 *  cambió, sólo el layout que lo renderiza. */
export function buildCopyText(job: FeatureJob): string {
  const verdicts = latestVerdicts(job.verdicts);
  const verdictLine = verdicts.length > 0
    ? "Veredictos: " + verdicts
      .map((v) =>
        `${featureVerdictKeyLabel(v.validator_key)}=${featureVerdictLabel(v.state)}`)
      .join(" · ")
    : null;
  const runSeconds = durationSeconds(job.requested_at, job.finished_at);
  return [
    `# Feature · job #${job.id}`,
    `FR de origen: #${job.plan_id}`,
    `Service: ${job.service_slug ?? "—"}`,
    `Status: ${featureJobStatusLabel(job.status)}`,
    `Rondas: ${job.rounds}`,
    typeof job.design_job_id === "number"
      ? `Diseño de origen: design_job #${job.design_job_id}` : null,
    job.branch ? `Branch: ${job.branch}` : null,
    job.result_commit ? `Commit: ${job.result_commit}` : null,
    job.requested_at ? `Encolado: ${job.requested_at}` : null,
    job.finished_at ? `Terminó: ${job.finished_at}` : null,
    runSeconds != null ? `Duración: ${formatShortDuration(runSeconds)}` : null,
    typeof job.feedback_count === "number" && job.feedback_count > 0
      ? `Feedback recibido: ${job.feedback_count}` : null,
    verdictLine,
    job.last_error?.trim() ? `\n## Último error\n${job.last_error.trim()}` : null,
    job.questions_md?.trim()
      ? `\n## Preguntas del executor\n${job.questions_md.trim()}`
      : null,
  ].filter((l) => l !== null).join("\n");
}
