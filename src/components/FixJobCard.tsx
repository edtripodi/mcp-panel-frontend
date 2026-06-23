import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { Tooltip } from "@heroui/tooltip";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronDown, ChevronUp, GitBranch, GitCommitHorizontal,
} from "lucide-react";
import { useState } from "react";
import { mcp } from "../api/managementClient";
import type {
  FixJob, FixJobOutcome, FixJobStatus,
} from "../api/types";
import { ApiErrorMessage } from "./ApiErrorMessage";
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
 *  tiempos y diff_stat plegable. Se usa en el detail de un plan (bug)
 *  y en el panel global de auto-fix dentro de /bugs. */
export function FixJobCard({
  job, onOpenBug, showServiceSlug = false,
}: FixJobCardProps) {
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
  const enrichedDiffStat = detailQuery.data?.diff_stat ?? job.diff_stat;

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

      {expanded && enrichedDiffStat && (
        <div className="bg-default-50 rounded p-2 space-y-1">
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

      {expanded && detailQuery.isLoading && (
        <Spinner size="sm" label="Cargando detalle del job…" />
      )}
      {expanded && detailQuery.isError && (
        <ApiErrorMessage error={detailQuery.error} variant="inline" />
      )}
      {expanded
        && !detailQuery.isLoading
        && !detailQuery.isError
        && !enrichedDiffStat && (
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
    </li>
  );
}
