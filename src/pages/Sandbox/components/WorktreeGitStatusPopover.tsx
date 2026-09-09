import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Popover, PopoverContent, PopoverTrigger } from "@heroui/popover";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle, ArrowDownLeft, ArrowUpRight, GitBranch, Info,
} from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import { extractApiError } from "../../../api/extractApiError";
import {
  CANONICAL_WORKTREE_LABEL,
  type MountCommit,
  type WorktreeGitStatusResponse,
} from "../../../api/types";
import {
  extractMountNotFoundCode, isGitHostUnavailable,
} from "../utils/gitHostError";

const STATUS_STALE_MS = 30 * 1000;
const LOG_LIMIT = 10;

export interface WorktreeGitStatusPopoverProps {
  serviceSlug: string;
  worktreeLabel: string;
}

/** Popover con el detalle git completo de un worktree: branch, HEAD, dirty,
 *  ahead/behind vs upstream, y últimos N commits. Consumo del endpoint
 *  FR #1781. Fetch se dispara al abrir (no en montaje). */
export function WorktreeGitStatusPopover(
  { serviceSlug, worktreeLabel }: WorktreeGitStatusPopoverProps,
) {
  const [open, setOpen] = useState(false);

  const q = useQuery({
    queryKey: ["worktreeGitStatus", serviceSlug, worktreeLabel, LOG_LIMIT],
    queryFn: async () => (
      await mcp.get<WorktreeGitStatusResponse>(
        `/api/management/services/${serviceSlug}/worktrees/${encodeURIComponent(worktreeLabel)}/git`,
        { params: { log_limit: LOG_LIMIT } },
      )
    ).data,
    enabled: open,
    staleTime: STATUS_STALE_MS,
    refetchOnMount: false,
  });

  return (
    <Popover placement="left-start" isOpen={open} onOpenChange={setOpen}>
      <PopoverTrigger>
        <Button
          size="sm"
          variant="light"
          isIconOnly
          aria-label={`Ver git del worktree ${worktreeLabel}`}
        >
          <Info size={14} />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="p-0">
        <div className="w-[380px] max-h-[420px] overflow-y-auto p-3 space-y-2">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-divider">
            <div className="flex items-center gap-1.5 min-w-0">
              <GitBranch size={14} />
              <code className="text-sm font-semibold text-foreground truncate">
                {worktreeLabel}
              </code>
            </div>
            {q.data?.dirty && (
              <Chip size="sm" color="warning" variant="flat">Modificado</Chip>
            )}
          </div>

          {q.isPending && (
            <div className="flex items-center justify-center py-6">
              <Spinner size="sm" />
            </div>
          )}

          {q.isError && <GitStatusError error={q.error} />}

          {q.isSuccess && <GitStatusBody data={q.data} worktreeLabel={worktreeLabel} />}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function GitStatusError({ error }: { error: unknown }) {
  if (isGitHostUnavailable(error)) {
    return (
      <div className="flex items-start gap-2 rounded-md border border-warning-200 bg-warning-50 p-2">
        <AlertTriangle size={14} className="text-warning-700 flex-shrink-0 mt-0.5" />
        <p className="text-xs text-warning-700">
          Host git no responde. Reintentá en un momento.
        </p>
      </div>
    );
  }
  const notFound = extractMountNotFoundCode(error);
  if (notFound === "worktree_not_found") {
    return (
      <p className="text-xs text-default-500 italic">
        El worktree fue borrado. Refrescá la página.
      </p>
    );
  }
  return (
    <p className="text-xs text-danger">{extractApiError(error).message}</p>
  );
}

function GitStatusBody({
  data,
  worktreeLabel,
}: {
  data: WorktreeGitStatusResponse;
  worktreeLabel: string;
}) {
  // "Sin pushear" sólo cuando el worktree ES canonical: en canonical el HEAD
  // debería estar siempre en origin, así que la ausencia es señal accionable.
  // En feature branches con `ahead>0` es lo normal — no chip para no ruidear
  // (asimetría del contrato v2 del mount-server).
  const isCanonical = worktreeLabel === CANONICAL_WORKTREE_LABEL;
  const headMissingRemote =
    isCanonical && data.head != null && data.head.in_remote === false;
  return (
    <>
      <div className="grid grid-cols-2 gap-2 text-[11px]">
        <div>
          <p className="text-default-500 uppercase font-semibold tracking-wide">
            Branch
          </p>
          <p className="text-foreground truncate">
            {data.branch ?? <span className="italic text-default-400">detached</span>}
          </p>
        </div>
        <div>
          <p className="text-default-500 uppercase font-semibold tracking-wide">
            HEAD
          </p>
          <code className="text-foreground text-[11px]">
            {data.head?.short ?? "—"}
          </code>
        </div>
        <div className="flex items-center gap-1">
          <ArrowUpRight size={11} className="text-warning-700" />
          <span className="text-default-600">
            <b>{data.ahead}</b> ahead
          </span>
        </div>
        <div className="flex items-center gap-1">
          <ArrowDownLeft size={11} className="text-default-500" />
          <span className="text-default-600">
            <b>{data.behind}</b> behind
          </span>
        </div>
      </div>

      {headMissingRemote && (
        <div className="flex items-start gap-2 rounded-md border border-warning-200 bg-warning-50 p-2">
          <AlertTriangle size={14} className="text-warning-700 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-warning-700">
            El HEAD de <code>canonical</code> no está en el remoto. Pushealo
            antes de buildear (el mount-server rechazaría con 400).
          </p>
        </div>
      )}

      <div className="pt-2 border-t border-divider">
        <p className="text-[11px] text-default-500 uppercase font-semibold tracking-wide mb-1">
          Últimos {data.log.length} commits
        </p>
        {data.log.length === 0
          ? (
            <p className="text-[11px] text-default-400 italic">Sin commits.</p>
          )
          : <CommitList commits={data.log} />}
      </div>
    </>
  );
}

function CommitList({ commits }: { commits: MountCommit[] }) {
  return (
    <ul className="space-y-1">
      {commits.map((c) => (
        <li key={c.sha} className="flex items-start gap-2 text-[11px]">
          <code className="text-default-500 flex-shrink-0 mt-0.5">
            {c.short}
          </code>
          <div className="min-w-0 flex-1">
            <p className="text-foreground truncate" title={c.subject}>
              {c.subject}
            </p>
            <p className="text-[10px] text-default-500 truncate">
              {c.author_name} · {formatRelative(c.at)}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function formatRelative(iso: string): string {
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return "—";
  const diffSec = Math.floor((Date.now() - then) / 1000);
  if (diffSec < 0) return "en el futuro";
  if (diffSec < 60) return `hace ${diffSec}s`;
  if (diffSec < 3600) return `hace ${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86400) return `hace ${Math.floor(diffSec / 3600)}h`;
  return `hace ${Math.floor(diffSec / 86400)}d`;
}
