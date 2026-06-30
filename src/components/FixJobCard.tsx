import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { Tooltip } from "@heroui/tooltip";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronDown, ChevronUp, GitBranch, GitCommitHorizontal,
} from "lucide-react";
import { useMemo, useState } from "react";
import { mcp } from "../api/managementClient";
import type {
  FixJob, FixJobOutcome, FixJobStatus, PlanEvent, PlanFull,
} from "../api/types";
import { ApiErrorMessage } from "./ApiErrorMessage";
import { FixJobCostSummary } from "./FixJobCostSummary";
import { FixJobPipeline } from "./FixJobPipeline";
import { MarkdownView } from "./MarkdownView";
import { PlanEventPayload } from "./PlanEventPayload";
import { formatDateTime } from "../pages/Plans/utils/formatDateTime";

const OUTCOME_LABEL: Record<FixJobOutcome, string> = {
  fixed: "Resuelto",
  no_fix_needed: "Sin fix necesario",
  needs_human: "Necesita humano",
  merged: "Mergeado",
};

const OUTCOME_COLOR: Record<
  FixJobOutcome,
  "default" | "success" | "warning" | "danger"
> = {
  fixed: "success",
  merged: "success",
  no_fix_needed: "default",
  needs_human: "warning",
};

const STATUS_LABEL: Record<FixJobStatus, string> = {
  queued: "En cola",
  running: "Ejecutando",
  verifying: "Verificando",
  pushed: "Pushed",
  failed: "Falló",
  abandoned: "Abandonado",
};

const STATUS_COLOR: Record<
  FixJobStatus,
  "default" | "primary" | "success" | "warning" | "danger"
> = {
  queued: "default",
  running: "primary",
  verifying: "primary",
  pushed: "success",
  failed: "danger",
  abandoned: "default",
};

// Etiquetas de los kinds relevantes para el contexto auto-fix. Los demás se
// excluyen del timeline embebido (viewed, priority_changed, etc.) para no
// distraer del hilo "qué hizo el bot". El detalle completo está en el tab
// Eventos del bug.
const TIMELINE_KIND_LABEL: Record<string, string> = {
  created: "Bug reportado",
  fix_job_queued: "Encolado para el bot",
  autofix_claimed: "Bot tomó el bug",
  started_work: "Bot empezó a trabajar",
  comment: "Avance del bot",
  answered: "Bot respondió",
  need_human: "Bot se trabó",
  ready_review: "Listo para revisar",
  fixed: "Cerrado como fixeado",
  status_changed: "Cambio de estado",
};

const TIMELINE_KIND_COLOR: Record<
  string,
  "default" | "primary" | "secondary" | "success" | "warning" | "danger"
> = {
  created: "default",
  fix_job_queued: "default",
  autofix_claimed: "secondary",
  started_work: "primary",
  comment: "default",
  answered: "warning",
  need_human: "danger",
  ready_review: "warning",
  fixed: "success",
  status_changed: "primary",
};

const TIMELINE_KINDS = new Set<string>(Object.keys(TIMELINE_KIND_LABEL));

// Kinds que llevan la "decisión" final del bot. Los buscamos para promover su
// payload al lugar donde antes mostrábamos el mensaje genérico.
const DECISION_KINDS = new Set(["answered", "need_human", "ready_review"]);

export interface FixJobCardProps {
  job: FixJob;
  /** Si está, se llama al hacer click en el header "job #N · bug #M".
   *  Útil cuando la card vive en un panel global y el usuario quiere
   *  abrir el bug asociado en el modal. */
  onOpenBug?: (planId: number) => void;
  /** Si true, muestra un chip con `service_slug` del job. Útil en el
   *  panel global de fix_jobs (en /plans no hace falta porque ya estás
   *  parado en un service). Default false. */
  showServiceSlug?: boolean;
}

/** Card unitaria de un FixJob: chips de status/outcome, branch+sha,
 *  tiempos, descripción del bug, timeline del bot con narrativa, y
 *  diff_stat plegable. Se usa en el detail de un plan (bug) y en el panel
 *  global de auto-fix dentro de /bugs. */
export function FixJobCard({
  job, onOpenBug, showServiceSlug = false,
}: FixJobCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [bugBodyOpen, setBugBodyOpen] = useState(false);
  const outcomeLabel = job.outcome
    ? (OUTCOME_LABEL[job.outcome] ?? job.outcome)
    : null;
  const outcomeColor = job.outcome ? OUTCOME_COLOR[job.outcome] : "default";
  const statusLabel = STATUS_LABEL[job.status] ?? job.status;
  const statusColor = STATUS_COLOR[job.status] ?? "default";
  const shortSha = job.result_commit ? job.result_commit.slice(0, 7) : null;

  // Drill-down lazy: solo fetcheamos detalles si el user expande la card.
  // - fix_jobs/{id}: agrega `commit_subject` y `base_sha` no presentes en lista.
  // - plans/{id}: title + body_md del bug.
  // - plans/{id}/events: timeline para mostrar qué pensó/hizo el bot.
  const detailQuery = useQuery({
    queryKey: ["getFixJobDetail", job.id],
    queryFn: async () => (
      await mcp.get<FixJob>(`/api/management/fix_jobs/${job.id}`)
    ).data,
    enabled: expanded,
    staleTime: 60_000,
  });
  const planDetailQuery = useQuery({
    queryKey: ["getPlanDetailForFixJob", job.plan_id],
    queryFn: async () => (
      await mcp.get<PlanFull>(`/api/management/plans/${job.plan_id}`)
    ).data,
    enabled: expanded,
    staleTime: 60_000,
  });
  const planEventsQuery = useQuery({
    queryKey: ["getListarPlanEvents", job.plan_id],
    queryFn: async () => (
      await mcp.get<PlanEvent[]>(`/api/management/plans/${job.plan_id}/events`)
    ).data,
    enabled: expanded,
    staleTime: 60_000,
  });

  const enrichedDiffStat = detailQuery.data?.diff_stat ?? job.diff_stat;
  const costSummary = detailQuery.data?.cost_summary ?? null;
  const pipelineRounds = detailQuery.data?.rounds;
  const pipelinePhases = detailQuery.data?.phases;
  const planTitle = planDetailQuery.data?.title;
  const planBody = planDetailQuery.data?.body_md;

  // Timeline filtrado a kinds relevantes para el contexto auto-fix.
  // Eventos ordenados ascendente (más viejo primero) para narrar la corrida.
  const timeline = useMemo<PlanEvent[]>(() => {
    const events = (planEventsQuery.data ?? []).filter(Boolean);
    return events
      .filter((e) => TIMELINE_KINDS.has(e.kind))
      .sort((a, b) => (
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      ));
  }, [planEventsQuery.data]);

  // Decisión final del bot — si la tenemos, reemplaza el mensaje genérico
  // de "no se generó diff". Tomamos la última (más reciente) por si hubo
  // varias (reopened + need_human, p.ej.).
  const decisionEvent = useMemo<PlanEvent | null>(() => {
    for (let i = timeline.length - 1; i >= 0; i--) {
      if (DECISION_KINDS.has(timeline[i].kind)) return timeline[i];
    }
    return null;
  }, [timeline]);

  const detailsLoading = detailQuery.isLoading
    || planDetailQuery.isLoading
    || planEventsQuery.isLoading;
  const detailsError = detailQuery.error
    ?? planDetailQuery.error
    ?? planEventsQuery.error;

  return (
    <li className="border border-default-200 rounded-md p-3 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <code className="text-xs text-default-500">job #{job.id}</code>
        {onOpenBug ? (
          <button
            type="button"
            onClick={() => onOpenBug(job.plan_id)}
            className="text-xs text-primary hover:underline"
            aria-label={`Abrir bug #${job.plan_id}`}
          >
            <code>bug #{job.plan_id}</code>
          </button>
        ) : (
          <code className="text-xs text-default-500">bug #{job.plan_id}</code>
        )}
        <Chip size="sm" variant="flat" color={statusColor}>
          {statusLabel}
        </Chip>
        {outcomeLabel && (
          <Chip size="sm" variant="bordered" color={outcomeColor}>
            {outcomeLabel}
          </Chip>
        )}
        {showServiceSlug && (
          <Chip size="sm" variant="flat" color="default">
            <code className="text-xs">{job.service_slug}</code>
          </Chip>
        )}
        <Button
          size="sm"
          variant="light"
          className="ml-auto"
          startContent={
            expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />
          }
          onPress={() => setExpanded((v) => !v)}
        >
          {expanded ? "Ocultar detalle" : "Ver detalle"}
        </Button>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-default-600">
        {job.result_branch && (
          <span className="flex items-center gap-1">
            <GitBranch size={12} className="text-default-400" />
            <code>{job.result_branch}</code>
          </span>
        )}
        {shortSha && (
          <Tooltip content={job.result_commit ?? ""}>
            <span className="flex items-center gap-1">
              <GitCommitHorizontal size={12} className="text-default-400" />
              <code>{shortSha}</code>
            </span>
          </Tooltip>
        )}
        {job.picked_at && (
          <span>
            <span className="text-default-400">Iniciado:</span>{" "}
            {formatDateTime(job.picked_at)}
          </span>
        )}
        {job.finished_at && (
          <span>
            <span className="text-default-400">Terminado:</span>{" "}
            {formatDateTime(job.finished_at)}
          </span>
        )}
      </div>

      {expanded && (
        <div className="space-y-3 pt-1">
          {/* Costo agregado de la corrida — sólo cuando el detail cargó. */}
          {detailQuery.data && (
            <FixJobCostSummary summary={costSummary} />
          )}

          {/* Descripción del bug — colapsable porque puede ser larga. */}
          {planTitle && (
            <div className="bg-default-50 rounded p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex flex-col">
                  <p className="text-xs font-semibold text-default-500 uppercase">
                    Bug que intentó arreglar
                  </p>
                  <p className="text-sm font-medium text-default-800">
                    {planTitle}
                  </p>
                </div>
                {planBody && (
                  <Button
                    size="sm"
                    variant="light"
                    startContent={
                      bugBodyOpen
                        ? <ChevronUp size={14} />
                        : <ChevronDown size={14} />
                    }
                    onPress={() => setBugBodyOpen((v) => !v)}
                  >
                    {bugBodyOpen ? "Ocultar descripción" : "Ver descripción"}
                  </Button>
                )}
              </div>
              {bugBodyOpen && planBody && (
                <div className="border-t border-default-200 pt-2">
                  <MarkdownView source={planBody} />
                </div>
              )}
            </div>
          )}

          {/* Timeline + decisión narrativa del bot. */}
          {timeline.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-default-500 uppercase">
                Timeline del bot
              </p>
              <ol className="space-y-2">
                {timeline.map((e) => {
                  const label = TIMELINE_KIND_LABEL[e.kind] ?? e.kind;
                  const color = TIMELINE_KIND_COLOR[e.kind] ?? "default";
                  const hasPayload = e.payload_json
                    && Object.keys(e.payload_json).length > 0;
                  return (
                    <li
                      key={e.id}
                      className="border-l-2 border-default-200 pl-3 py-1"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Chip size="sm" variant="flat" color={color}>
                          {label}
                        </Chip>
                        <span className="text-xs text-default-500">
                          {formatDateTime(e.created_at)}
                        </span>
                      </div>
                      {hasPayload && e.payload_json && (
                        <PlanEventPayload
                          kind={e.kind}
                          payload={e.payload_json}
                          omitUnknownPayload
                        />
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          )}

          {/* Pipeline del bot: rounds + phases con I/O y métricas. Sólo
              cuando el detail cargó (el listado no trae estos campos). */}
          {detailQuery.data && (
            <FixJobPipeline
              jobId={job.id}
              rounds={pipelineRounds}
              phases={pipelinePhases}
            />
          )}

          {/* Diff_stat — el commit del fix, si hubo. */}
          {enrichedDiffStat && (
            <div className="bg-default-50 rounded p-2 space-y-1">
              <p className="text-xs font-semibold text-default-500 uppercase">
                Cambios del fix
              </p>
              {enrichedDiffStat.commit_subject && (
                <p className="text-xs text-default-700 font-medium">
                  {enrichedDiffStat.commit_subject}
                </p>
              )}
              {(enrichedDiffStat.head_sha || enrichedDiffStat.base_sha) && (
                <p className="text-xs text-default-500">
                  {enrichedDiffStat.base_sha && (
                    <>
                      base <code>{enrichedDiffStat.base_sha.slice(0, 7)}</code>
                    </>
                  )}
                  {enrichedDiffStat.base_sha && enrichedDiffStat.head_sha && " → "}
                  {enrichedDiffStat.head_sha && (
                    <>
                      head <code>{enrichedDiffStat.head_sha.slice(0, 7)}</code>
                    </>
                  )}
                </p>
              )}
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="text-default-500">
                  {enrichedDiffStat.files_changed} archivo{enrichedDiffStat.files_changed === 1 ? "" : "s"}
                </span>
                <span className="text-success-700">
                  +{enrichedDiffStat.total_added}
                </span>
                <span className="text-danger">
                  −{enrichedDiffStat.total_removed}
                </span>
              </div>
              {enrichedDiffStat.files.length > 0 && (
                <ul className="text-xs space-y-0.5 pt-1">
                  {enrichedDiffStat.files.map((f) => (
                    <li
                      key={f.path}
                      className="flex flex-wrap items-center gap-2"
                    >
                      <Chip size="sm" variant="flat" color="default">
                        {f.status}
                      </Chip>
                      <code className="text-default-700 break-all">{f.path}</code>
                      {!f.binary && (
                        <>
                          <span className="text-success-700">+{f.added}</span>
                          <span className="text-danger">−{f.removed}</span>
                        </>
                      )}
                      {f.binary && (
                        <span className="text-default-400">(binario)</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Si NO hubo diff, mostrar la "decisión" del bot si el timeline
              ya la tiene (answered/need_human/ready_review). Si tampoco la
              hay (timeline vacío o corrida en curso), mensaje contextual
              como fallback. */}
          {!enrichedDiffStat && !decisionEvent && !detailsLoading
            && !detailsError && (
            <p className="text-xs text-default-500 bg-default-50 rounded p-2">
              {job.outcome === "needs_human"
                ? "El bot decidió que esta corrida necesita intervención humana — no se generó diff."
                : job.outcome === "no_fix_needed"
                  ? "El bot concluyó que no hacía falta fix — no se generó diff."
                  : job.status === "queued" || job.status === "running"
                    ? "Corrida aún en curso — el diff aparecerá cuando el bot termine."
                    : "Esta corrida no produjo un diff."}
            </p>
          )}

          {detailsLoading && (
            <Spinner size="sm" label="Cargando detalle del job…" />
          )}
          {detailsError && (
            <ApiErrorMessage error={detailsError} variant="inline" />
          )}
        </div>
      )}
    </li>
  );
}
