import { Chip } from "@heroui/chip";
import { Select, SelectItem } from "@heroui/select";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, GitBranch, GitCommit } from "lucide-react";
import { useMemo, useState } from "react";
import { mcp } from "../../../api/managementClient";
import { extractApiError } from "../../../api/extractApiError";
import {
  CANONICAL_WORKTREE_LABEL,
  normalizeMountWorktrees,
  type MountRecentCommitsResponse,
  type MountState,
  type PlanKind,
} from "../../../api/types";
import { CommitAttributionAccordion } from "./CommitAttributionAccordion";
import {
  extractMountNotFoundCode, isGitHostUnavailable,
} from "../utils/gitHostError";

const COMMITS_STALE_MS = 30 * 1000;
const DEFAULT_LIMIT = 5;

export interface MountRecentCommitsListProps {
  serviceSlug: string;
  mount: MountState;
  /** Handler para abrir el modal de Plan/FR/Bug/Directive desde el popover
   *  de detalle del commit. Sin él, el PlanChip del attribution queda
   *  informativo (no navega). */
  onOpenPlan?: (planId: number, kind: PlanKind) => void;
}

/** Tab "Commits" del drawer detalle. Selector de worktree + últimos N
 *  commits del HEAD del ref del worktree seleccionado (endpoint FR #1767).
 *  Default worktree = `applied_label` (si existe) o `canonical`. */
export function MountRecentCommitsList(
  { serviceSlug, mount, onOpenPlan }: MountRecentCommitsListProps,
) {
  const worktrees = useMemo(() => normalizeMountWorktrees(mount), [mount]);
  const defaultWorktree =
    mount.applied_label ??
    (worktrees.length > 0 ? worktrees[0].label : CANONICAL_WORKTREE_LABEL);

  const [selectedWorktree, setSelectedWorktree] = useState(defaultWorktree);

  const q = useQuery({
    queryKey: ["mountRecentCommits", serviceSlug, selectedWorktree, DEFAULT_LIMIT],
    queryFn: async () => (
      await mcp.get<MountRecentCommitsResponse>(
        `/api/management/services/${serviceSlug}/mount/recent_commits`,
        { params: { worktree: selectedWorktree, limit: DEFAULT_LIMIT } },
      )
    ).data,
    staleTime: COMMITS_STALE_MS,
    refetchOnMount: false,
  });

  if (worktrees.length === 0) {
    return (
      <div className="rounded-md border border-divider bg-content1 p-3">
        <p className="text-xs text-default-500 italic">
          El sandbox no tiene worktrees creados. Creá uno desde la tab
          <b> Worktrees</b> para ver commits.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3 flex-wrap">
        <Select
          size="sm"
          label="Worktree"
          selectedKeys={[selectedWorktree]}
          onSelectionChange={(keys) => {
            const key = Array.from(keys as Iterable<string>)[0];
            if (key) setSelectedWorktree(key);
          }}
          className="max-w-[220px]"
          aria-label="Worktree del que mostrar commits"
        >
          {worktrees.map((wt) => (
            <SelectItem key={wt.label}>{wt.label}</SelectItem>
          ))}
        </Select>
        {q.data?.ref && (
          <Chip
            size="sm"
            variant="flat"
            color="default"
            startContent={<GitBranch size={12} />}
          >
            {q.data.ref}
          </Chip>
        )}
      </div>

      {q.isPending && (
        <div className="flex items-center justify-center py-6">
          <Spinner size="sm" />
        </div>
      )}

      {q.isError && <CommitsError error={q.error} />}

      {q.isSuccess && q.data.commits.length === 0 && (
        <p className="text-xs text-default-400 italic px-1">
          Sin commits en la ref.
        </p>
      )}

      {q.isSuccess && q.data.commits.length > 0 && (
        <ul className="space-y-2">
          {q.data.commits.map((c) => (
            <li key={c.sha}>
              <CommitAttributionAccordion
                serviceSlug={serviceSlug}
                sha={c.sha}
                worktree={selectedWorktree}
                onOpenPlan={onOpenPlan}
              >
                <div className="flex items-start gap-2">
                  <GitCommit
                    size={14}
                    className="text-default-500 flex-shrink-0 mt-0.5"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <code className="text-xs text-default-500">{c.short}</code>
                      <p
                        className="text-sm text-foreground truncate"
                        title={c.subject}
                      >
                        {c.subject}
                      </p>
                    </div>
                    <p className="text-[11px] text-default-500 truncate">
                      {c.author_name} &lt;{c.author_email}&gt; ·{" "}
                      {formatRelative(c.at)}
                    </p>
                  </div>
                </div>
              </CommitAttributionAccordion>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CommitsError({ error }: { error: unknown }) {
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
      <p className="text-xs text-default-500 italic px-1">
        El worktree fue borrado. Elegí otro o refrescá la página.
      </p>
    );
  }
  if (notFound === "mount_not_initialized") {
    return (
      <p className="text-xs text-default-500 italic px-1">
        El sandbox no está inicializado.
      </p>
    );
  }
  return (
    <p className="text-xs text-danger px-1">
      {extractApiError(error).message}
    </p>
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
