import { Chip } from "@heroui/chip";
import { Select, SelectItem } from "@heroui/select";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, GitCommit } from "lucide-react";
import { useMemo } from "react";
import { mcp } from "../../../../api/managementClient";
import { extractApiError } from "../../../../api/extractApiError";
import {
  CANONICAL_WORKTREE_LABEL,
  normalizeMountWorktrees,
  type MountRecentCommitsResponse,
  type MountState,
  type MountWorktreeItem,
} from "../../../../api/types";
import { CommitAttributionBlock } from "../CommitAttributionAccordion";
import { formatRelative } from "../../utils/formatRelative";
import {
  extractMountNotFoundCode,
  isGitHostUnavailable,
} from "../../utils/gitHostError";

const COMMITS_STALE_MS = 30 * 1000;
const DEFAULT_LIMIT = 10;
const MOUNT_STALE_MS = 60 * 1000;

export interface CommitPickerListProps {
  serviceSlug: string;
  selectedWorktree: string;
  onSelectWorktree: (label: string) => void;
  selectedSha: string | null;
  onSelectSha: (sha: string) => void;
}

interface BranchOption {
  /** Worktree label — key interno, va al query param `worktree=`. */
  worktreeLabel: string;
  /** Branch checked-out en ese worktree — lo que el usuario ve y entiende
   *  como "de qué rama voy a agarrar commits". Fallback al label si el host
   *  git no responde o el worktree está detached. */
  branchDisplay: string;
  isCanonical: boolean;
}

function toBranchOption(wt: MountWorktreeItem): BranchOption {
  const branch = wt.git?.ref ?? wt.branch ?? null;
  const isCanonical =
    wt.label === CANONICAL_WORKTREE_LABEL || wt.kind === "canonical";
  return {
    worktreeLabel: wt.label,
    branchDisplay: branch ?? wt.label,
    isCanonical,
  };
}

/** Selector de commit para el `BuildConfirmModal`. Reexpone los worktrees
 *  del sandbox como "ramas" para alinearse con lo que el BE espera
 *  (`git_ref` = branch/tag/SHA). El worktree label sigue siendo el key
 *  interno del query (`?worktree=`), pero el usuario ve el nombre de la
 *  rama subyacente (`git.ref`) — canonical se muestra como su branch real
 *  (típicamente `main`) con chip "principal". Al clickear un commit,
 *  prefill el `git_ref` con el SHA completo.
 *
 *  Query keys reusadas para dedup: `["getMountState", slug]` (padres:
 *  detail panels de Sbx/BE) y `["mountRecentCommits", slug, worktree,
 *  10]` (idem drawer worktrees). */
export function CommitPickerList({
  serviceSlug,
  selectedWorktree,
  onSelectWorktree,
  selectedSha,
  onSelectSha,
}: CommitPickerListProps) {
  const mountQuery = useQuery({
    queryKey: ["getMountState", serviceSlug],
    queryFn: async () => (
      await mcp.get<MountState>(
        `/api/management/services/${serviceSlug}/mount`,
      )
    ).data,
    staleTime: MOUNT_STALE_MS,
    refetchOnMount: false,
  });

  const worktrees = useMemo(
    () => normalizeMountWorktrees(mountQuery.data),
    [mountQuery.data],
  );

  const options = useMemo<BranchOption[]>(() => {
    const opts = worktrees.map(toBranchOption);
    return [
      ...opts.filter((o) => o.isCanonical),
      ...opts.filter((o) => !o.isCanonical),
    ];
  }, [worktrees]);

  const commitsQuery = useQuery({
    queryKey: [
      "mountRecentCommits",
      serviceSlug,
      selectedWorktree,
      DEFAULT_LIMIT,
    ],
    queryFn: async () => (
      await mcp.get<MountRecentCommitsResponse>(
        `/api/management/services/${serviceSlug}/mount/recent_commits`,
        { params: { worktree: selectedWorktree, limit: DEFAULT_LIMIT } },
      )
    ).data,
    staleTime: COMMITS_STALE_MS,
    refetchOnMount: false,
    enabled: !mountQuery.isLoading && options.length > 0,
  });

  if (mountQuery.isLoading) {
    return (
      <div className="flex items-center justify-center py-6">
        <Spinner size="sm" />
      </div>
    );
  }

  if (options.length === 0) {
    return (
      <p className="text-xs text-default-500 italic px-1">
        No hay ramas registradas para este service. Usá "Ref manual" para
        pasar un branch / tag / SHA arbitrario.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 flex-wrap">
        <Select
          size="sm"
          label="Rama"
          selectedKeys={[selectedWorktree]}
          onSelectionChange={(keys) => {
            const key = Array.from(keys as Iterable<string>)[0];
            if (key) onSelectWorktree(key);
          }}
          className="max-w-[280px]"
          aria-label="Rama de la que elegir commit"
        >
          {options.map((o) => (
            <SelectItem key={o.worktreeLabel} textValue={o.branchDisplay}>
              <div className="flex items-center gap-2">
                <span>{o.branchDisplay}</span>
                {o.isCanonical && (
                  <Chip size="sm" variant="flat" color="primary">
                    principal
                  </Chip>
                )}
              </div>
            </SelectItem>
          ))}
        </Select>
      </div>

      {commitsQuery.isPending && (
        <div className="flex items-center justify-center py-4">
          <Spinner size="sm" />
        </div>
      )}

      {commitsQuery.isError && <CommitsError error={commitsQuery.error} />}

      {commitsQuery.isSuccess && commitsQuery.data.commits.length === 0 && (
        <p className="text-xs text-default-400 italic px-1">
          Sin commits en la ref.
        </p>
      )}

      {commitsQuery.isSuccess && commitsQuery.data.commits.length > 0 && (
        <ul
          className="max-h-64 overflow-auto space-y-1.5 border border-default-200 rounded-md p-1.5 bg-default-50"
          role="listbox"
          aria-label="Últimos commits del worktree"
        >
          {commitsQuery.data.commits.map((c) => {
            const isSelected = selectedSha === c.sha;
            return (
              <li
                key={c.sha}
                role="option"
                aria-selected={isSelected}
                tabIndex={0}
                onClick={() => onSelectSha(c.sha)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectSha(c.sha);
                  }
                }}
                className={[
                  "rounded-md border p-2 cursor-pointer transition-colors",
                  isSelected
                    ? "border-primary-300 bg-primary-50 ring-1 ring-primary-200"
                    : "border-divider bg-content1 hover:bg-default-100",
                ].join(" ")}
              >
                <div className="flex items-start gap-2">
                  <GitCommit
                    size={14}
                    className={
                      isSelected
                        ? "text-primary mt-0.5"
                        : "text-default-500 mt-0.5"
                    }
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
                      {c.author_name} · {formatRelative(c.at)}
                    </p>
                  </div>
                </div>
                {isSelected && (
                  <div className="mt-2" onClick={(e) => e.stopPropagation()}>
                    <CommitAttributionBlock
                      serviceSlug={serviceSlug}
                      sha={c.sha}
                      worktree={selectedWorktree}
                      className="border-primary-200 bg-content1"
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function CommitsError({ error }: { error: unknown }) {
  if (isGitHostUnavailable(error)) {
    return (
      <div className="flex items-start gap-2 rounded-md border border-warning-200 bg-warning-50 p-2">
        <AlertTriangle
          size={14}
          className="text-warning-700 flex-shrink-0 mt-0.5"
        />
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
        El sandbox no está inicializado — el picker no puede resolver commits.
        Podés seguir usando el input manual de ref.
      </p>
    );
  }
  return (
    <p className="text-xs text-danger px-1">
      {extractApiError(error).message}
    </p>
  );
}
