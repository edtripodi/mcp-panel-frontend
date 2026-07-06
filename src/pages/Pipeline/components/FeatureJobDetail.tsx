import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { Tooltip } from "@heroui/tooltip";
import { useQuery } from "@tanstack/react-query";
import {
  GitBranch, GitCommitHorizontal, GitMerge, MessageSquare, RotateCw,
} from "lucide-react";
import { mcp } from "../../../api/managementClient";
import {
  featureJobStatusColor, featureJobStatusLabel, featureVerdictLabel,
} from "../../../api/labels";
import type { FeatureJob } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { CopyButton } from "../../../components/CopyButton";
import { FeatureRefChip } from "../../../components/FeatureRefChip";
import { MarkdownView } from "../../../components/MarkdownView";
import { VerdictChip } from "../../../components/VerdictChip";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import type { PipelineModalView } from "../types/modalView";
import { PipelineTraceability } from "./PipelineTraceability";

function buildCopyText(job: FeatureJob): string {
  const v = job.verdicts;
  const verdictLine = v && (v.diff || v.e2e || v.security)
    ? `Veredictos: diff=${featureVerdictLabel(v.diff)} · e2e=${featureVerdictLabel(v.e2e)} · seguridad=${featureVerdictLabel(v.security)}`
    : null;
  return [
    `# Feature · job #${job.id}`,
    `FR de origen: #${job.plan_id}`,
    `Service: ${job.service_slug ?? "—"}`,
    `Status: ${featureJobStatusLabel(job.status)}`,
    `Rondas: ${job.rounds}`,
    job.branch ? `Branch: ${job.branch}` : null,
    job.commit_sha ? `Commit: ${job.commit_sha}` : null,
    verdictLine,
    job.questions_md?.trim()
      ? `\n## Preguntas del executor\n${job.questions_md.trim()}`
      : null,
  ].filter((l) => l !== null).join("\n");
}

export interface FeatureJobDetailProps {
  /** Job lite de la card (fallback + service_slug); se refetchea el detalle. */
  lite: FeatureJob;
  onClose: () => void;
  /** Pivotea a una vista de acción sobre el job ya resuelto. */
  onOpenAction: (view: PipelineModalView) => void;
}

/** Detalle de una corrida del executor (`GET /feature_jobs/{id}`): verdicts
 *  V1/V2/V3 + branch/commit + preguntas abiertas. Expone answer (gate
 *  read_public), approve_merge y requeue (gate staff-BE del slug o admin). */
export function FeatureJobDetail({ lite, onClose, onOpenAction }: FeatureJobDetailProps) {
  const { isAdmin, has } = useWorkspace();
  const jobId = lite.id;
  const { data, isLoading, error } = useQuery({
    queryKey: ["getFeatureJob", jobId],
    queryFn: async () => (
      await mcp.get<FeatureJob>(`/api/management/feature_jobs/${jobId}`)
    ).data,
  });
  const job: FeatureJob | undefined = data ? { ...lite, ...data } : undefined;

  const v = job?.verdicts;
  const shortSha = job?.commit_sha ? job.commit_sha.slice(0, 12) : null;

  // Gate de las decisiones (nota 387): staff backend del slug o admin. Proxy
  // staff-signal `create_plan` sobre el service; el server revalida igual.
  const serviceSlug = job?.service_slug ?? lite.service_slug ?? "";
  const canDecide = isAdmin
    || (!!serviceSlug && has("create_plan", { type: "service", id: serviceSlug }));

  const canAnswer = job?.status === "awaiting_answers";
  const canMerge = job?.status === "ready_review";
  const canRequeue = job?.status === "need_human" || job?.status === "failed";

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg md:text-xl font-semibold text-foreground">
              Feature · job #{jobId}
            </h2>
            {job && (
              <Chip size="sm" variant="flat" color={featureJobStatusColor(job.status)}>
                {featureJobStatusLabel(job.status)}
              </Chip>
            )}
          </div>
          {job && (
            <CopyButton
              text={buildCopyText(job)}
              ariaLabel="Copiar el detalle del feature"
              tooltip="Copiar el detalle del feature al portapapeles"
            />
          )}
        </div>
        {job && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-default-500">
            <FeatureRefChip planId={job.plan_id} />
            {job.service_slug ? <code>{job.service_slug}</code> : null}
            <span>{job.rounds === 1 ? "1 ronda" : `${job.rounds} rondas`}</span>
          </div>
        )}
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        {isLoading ? (
          <Spinner size="sm" label="Cargando feature…" />
        ) : error || !job ? (
          <ApiErrorMessage error={error ?? new Error("Corrida no encontrada.")} />
        ) : (
          <>
            <PipelineTraceability planId={job.plan_id} />
            <section className="space-y-2">
              <p className="text-xs font-semibold text-default-500 uppercase">
                Veredictos de verificación
              </p>
              {v && (v.diff || v.e2e || v.security) ? (
                <div className="flex flex-wrap gap-1.5">
                  {v.diff && <VerdictChip dimension="diff" verdict={v.diff} />}
                  {v.e2e && <VerdictChip dimension="e2e" verdict={v.e2e} />}
                  {v.security && (
                    <VerdictChip dimension="security" verdict={v.security} />
                  )}
                </div>
              ) : (
                <p className="text-sm text-default-400 italic">
                  Todavía sin veredictos (el executor no llegó a verificar).
                </p>
              )}
            </section>

            {(job.branch || shortSha) && (
              <section className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-default-600">
                {job.branch && (
                  <span className="flex items-center gap-1">
                    <GitBranch size={12} className="text-default-400" />
                    <code>{job.branch}</code>
                  </span>
                )}
                {shortSha && (
                  <Tooltip content={job.commit_sha ?? ""}>
                    <span className="flex items-center gap-1">
                      <GitCommitHorizontal size={12} className="text-default-400" />
                      <code>{shortSha}</code>
                    </span>
                  </Tooltip>
                )}
              </section>
            )}

            {job.questions_md?.trim() && (
              <section className="bg-warning-50 border border-warning-200 rounded-md p-3 space-y-2">
                <p className="text-xs font-semibold text-warning-700 uppercase">
                  Preguntas del executor
                </p>
                <MarkdownView source={job.questions_md} enhanceCode />
              </section>
            )}
          </>
        )}
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        {job && canAnswer && (
          <Button
            size="sm"
            color="primary"
            variant="flat"
            startContent={<MessageSquare size={14} />}
            onPress={() => onOpenAction({ kind: "feature_answer", job })}
          >
            Contestar preguntas
          </Button>
        )}
        {job && canRequeue && (
          <GatedDecisionButton
            allowed={canDecide}
            color="warning"
            icon={<RotateCw size={14} />}
            label="Reintentar"
            onPress={() => onOpenAction({ kind: "feature_requeue", job })}
          />
        )}
        {job && canMerge && (
          <GatedDecisionButton
            allowed={canDecide}
            color="success"
            icon={<GitMerge size={14} />}
            label="Aprobar merge"
            onPress={() => onOpenAction({ kind: "feature_merge", job })}
          />
        )}
        <Button size="sm" variant="light" onPress={onClose}>Cerrar</Button>
      </footer>
    </div>
  );
}

/** Botón de decisión (merge/requeue) gateado por staff-signal. Cuando no
 *  está permitido, va disabled con tooltip (no se esconde: comunica que la
 *  acción existe pero requiere permiso). */
function GatedDecisionButton({
  allowed, color, icon, label, onPress,
}: {
  allowed: boolean;
  color: "success" | "warning";
  icon: React.ReactNode;
  label: string;
  onPress: () => void;
}) {
  if (allowed) {
    return (
      <Button size="sm" color={color} startContent={icon} onPress={onPress}>
        {label}
      </Button>
    );
  }
  return (
    <Tooltip content="Requiere ser staff del backend del slug o admin.">
      <span>
        <Button size="sm" color={color} isDisabled startContent={icon}>
          {label}
        </Button>
      </span>
    </Tooltip>
  );
}
