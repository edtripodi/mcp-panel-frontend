import { Chip } from "@heroui/chip";
import { Tooltip } from "@heroui/tooltip";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, GitCompare } from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import { CANONICAL_WORKTREE_LABEL, type MountDiffResponse } from "../../../api/types";
import { extractApiError } from "../../../api/extractApiError";
import { isGitHostUnavailable } from "../utils/gitHostError";

const DIFF_STALE_MS = 60 * 1000;

export interface WorktreeDiffChipProps {
  serviceSlug: string;
  /** Label del worktree a comparar contra `canonical`. Cuando es `canonical`
   *  el chip queda inactivo (no hay divergencia contra sí mismo). */
  right: string;
  /** Label del lado izquierdo. Default: `canonical`. */
  left?: string;
}

/** Chip on-demand que muestra la divergencia entre dos worktrees. Fetch
 *  disparado por hover/focus para no cascadear N requests al montar la
 *  tabla. Consumo del endpoint FR #1768. */
export function WorktreeDiffChip(
  { serviceSlug, right, left = CANONICAL_WORKTREE_LABEL }: WorktreeDiffChipProps,
) {
  const [enabled, setEnabled] = useState(false);
  const isCanonical = right === left;

  const q = useQuery({
    queryKey: ["mountDiff", serviceSlug, left, right],
    queryFn: async () => (
      await mcp.get<MountDiffResponse>(
        `/api/management/services/${serviceSlug}/mount/diff`,
        { params: { left, right } },
      )
    ).data,
    enabled: enabled && !isCanonical,
    staleTime: DIFF_STALE_MS,
    refetchOnMount: false,
  });

  if (isCanonical) {
    return (
      <span className="text-[11px] text-default-400 italic">—</span>
    );
  }

  const label = renderChipLabel(q);
  const color = renderChipColor(q);

  return (
    <Tooltip
      content={<DiffTooltip left={left} right={right} query={q} />}
      placement="top"
      delay={200}
      closeDelay={100}
    >
      <Chip
        size="sm"
        variant="flat"
        color={color}
        className="cursor-help"
        onMouseEnter={() => setEnabled(true)}
        onFocus={() => setEnabled(true)}
        startContent={<GitCompare size={10} />}
      >
        {label}
      </Chip>
    </Tooltip>
  );
}

function renderChipLabel(q: ReturnType<typeof useQuery<MountDiffResponse>>): string {
  if (!q.data && !q.isPending && !q.isError) return "Comparar";
  if (q.isPending) return "…";
  if (q.isError) {
    if (isGitHostUnavailable(q.error)) return "Host git ↯";
    return "Error";
  }
  const d = q.data!;
  if (d.ahead === 0 && d.behind === 0) return "Al día";
  return `+${d.ahead} −${d.behind}`;
}

function renderChipColor(
  q: ReturnType<typeof useQuery<MountDiffResponse>>,
): "default" | "warning" | "danger" | "success" {
  if (q.isError) return isGitHostUnavailable(q.error) ? "warning" : "danger";
  if (!q.data) return "default";
  if (q.data.ahead === 0 && q.data.behind === 0) return "success";
  return "warning";
}

interface DiffTooltipProps {
  left: string;
  right: string;
  query: ReturnType<typeof useQuery<MountDiffResponse>>;
}

function DiffTooltip({ left, right, query }: DiffTooltipProps) {
  return (
    <div className="flex flex-col gap-1 p-1 min-w-[240px] max-w-[320px]">
      <div className="flex items-center gap-1.5 pb-1 border-b border-divider">
        <GitCompare size={12} />
        <code className="text-xs text-foreground">{left}</code>
        <span className="text-default-400">↔</span>
        <code className="text-xs text-foreground">{right}</code>
      </div>
      {!query.data && !query.isPending && !query.isError && (
        <p className="text-[11px] text-default-500 italic">
          Pasá el mouse para calcular la divergencia.
        </p>
      )}
      {query.isPending && (
        <p className="text-[11px] text-default-500 italic">Calculando…</p>
      )}
      {query.isError && isGitHostUnavailable(query.error) && (
        <div className="flex items-start gap-1.5 text-[11px] text-warning-700">
          <AlertTriangle size={12} className="flex-shrink-0 mt-0.5" />
          <span>Host git no responde. Reintentá en un momento.</span>
        </div>
      )}
      {query.isError && !isGitHostUnavailable(query.error) && (
        <p className="text-[11px] text-danger">
          {extractApiError(query.error).message}
        </p>
      )}
      {query.data && <DiffTooltipData d={query.data} />}
    </div>
  );
}

function DiffTooltipData({ d }: { d: MountDiffResponse }) {
  return (
    <div className="flex flex-col gap-0.5 text-[11px] text-default-700">
      <div className="flex items-center gap-1.5">
        <ArrowUpRight size={11} className="text-warning-700" />
        <span>
          <b>{d.ahead}</b> ahead ({d.right.label})
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        <ArrowDownLeft size={11} className="text-default-500" />
        <span>
          <b>{d.behind}</b> behind ({d.left.label})
        </span>
      </div>
      <div className="pt-1 mt-0.5 border-t border-divider space-y-0.5">
        <div>
          <span className="text-default-500">Archivos: </span>
          {d.files_changed}
        </div>
        <div>
          <span className="text-default-500">Insertados: </span>
          <span className="text-success-700">+{d.additions}</span>
        </div>
        <div>
          <span className="text-default-500">Borrados: </span>
          <span className="text-danger">−{d.deletions}</span>
        </div>
      </div>
    </div>
  );
}
