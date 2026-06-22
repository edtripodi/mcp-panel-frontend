import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { Tooltip } from "@heroui/tooltip";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronDown, ChevronUp, GitBranch, GitCommitHorizontal,
} from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../../api/managementClient";
import type {
  FixJob, FixJobOutcome, FixJobStatus, FixJobsListResponse, PlanFull,
} from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { formatDateTime } from "../../utils/formatDateTime";

// Mapeo de outcome/status del auto-fix bot. Valores opcionales: si el
// backend devuelve uno fuera del set, caemos al fallback (chip default).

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

export interface PlanFixJobsTabProps {
  plan: PlanFull;
}

export function PlanFixJobsTab({ plan }: PlanFixJobsTabProps) {
  // El endpoint filtra por service_slug pero no por plan_id; traemos las
  // corridas del service y matcheamos por plan_id client-side.
  const { data, isLoading, error } = useQuery({
    queryKey: ["getListarFixJobs", plan.scope_id, plan.id],
    queryFn: async () => (
      await mcp.get<FixJobsListResponse>("/api/management/fix_jobs", {
        params: { service_slug: plan.scope_id, limit: 50 },
      })
    ).data,
    // Si hay corridas activas (queued/running/verifying), refetch cada 10s
    // para que el user vea el avance del bot sin reload. Cuando todas las
    // corridas relevantes terminaron, deja de pollear.
    refetchInterval: (query) => {
      const items = (query.state.data?.fix_jobs ?? [])
        .filter((j) => j && j.plan_id === plan.id);
      const hasActive = items.some(
        (j) => j.status === "queued"
          || j.status === "running"
          || j.status === "verifying",
      );
      return hasActive ? 10_000 : false;
    },
    refetchIntervalInBackground: false,
  });

  if (isLoading) return <Spinner size="sm" label="Cargando corridas del bot…" />;
  if (error) return <ApiErrorMessage error={error} />;

  const jobs = (data?.fix_jobs ?? []).filter(
    (j) => j && j.plan_id === plan.id,
  );

  if (jobs.length === 0) {
    return (
      <p className="text-default-500">
        Este bug aún no fue tomado por el bot de auto-fix. Puede que el
        service no tenga <code>auto_fix_enabled=true</code>, o que el bug
        haya sido claim-eado antes de que el bot lo viera.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-default-500">
        {jobs.length} corrida{jobs.length === 1 ? "" : "s"} del bot —
        ordenadas por más reciente primero.
      </p>
      <ul className="space-y-3">
        {jobs.map((j) => <FixJobCard key={j.id} job={j} />)}
      </ul>
    </div>
  );
}

function FixJobCard({ job }: { job: FixJob }) {
  const [expanded, setExpanded] = useState(false);
  const outcomeLabel = job.outcome
    ? (OUTCOME_LABEL[job.outcome] ?? job.outcome)
    : null;
  const outcomeColor = job.outcome ? OUTCOME_COLOR[job.outcome] : "default";
  const statusLabel = STATUS_LABEL[job.status] ?? job.status;
  const statusColor = STATUS_COLOR[job.status] ?? "default";
  const shortSha = job.result_commit ? job.result_commit.slice(0, 7) : null;

  // Drill-down lazy: solo fetcheamos el detalle si el user expande la card.
  // El detail agrega `commit_subject` y `base_sha` que no vienen en la lista.
  const detailQuery = useQuery({
    queryKey: ["getFixJobDetail", job.id],
    queryFn: async () => (
      await mcp.get<FixJob>(`/api/management/fix_jobs/${job.id}`)
    ).data,
    enabled: expanded,
    staleTime: 60_000,
  });
  // Mergeamos: el detalle puede traer campos extra (commit_subject,
  // head/base sha) que no vienen en el list endpoint.
  const enrichedDiffStat = expanded && detailQuery.data?.diff_stat
    ? detailQuery.data.diff_stat
    : job.diff_stat;

  return (
    <li className="border border-default-200 rounded-md p-3 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <code className="text-xs text-default-500">job #{job.id}</code>
        <Chip size="sm" variant="flat" color={statusColor}>
          {statusLabel}
        </Chip>
        {outcomeLabel && (
          <Chip size="sm" variant="bordered" color={outcomeColor}>
            {outcomeLabel}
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

      {enrichedDiffStat && (
        <div className="bg-default-50 rounded p-2 space-y-1">
          {enrichedDiffStat.commit_subject && (
            <p className="text-xs text-default-700 font-medium">
              {enrichedDiffStat.commit_subject}
            </p>
          )}
          {expanded && (enrichedDiffStat.head_sha || enrichedDiffStat.base_sha) && (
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

      {expanded && detailQuery.isLoading && (
        <Spinner size="sm" label="Cargando detalle del job…" />
      )}
      {expanded && detailQuery.isError && (
        <ApiErrorMessage error={detailQuery.error} variant="inline" />
      )}
    </li>
  );
}
