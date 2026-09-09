import { Autocomplete, AutocompleteItem } from "@heroui/autocomplete";
import { Chip } from "@heroui/chip";
import { AlertTriangle, GitCommit } from "lucide-react";
import { CANONICAL_WORKTREE_LABEL } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { shaMatches } from "../../../../lib/shaMatch";
import { formatRelative } from "../../utils/formatRelative";
import {
  extractMountNotFoundCode,
  isGitHostUnavailable,
} from "../../utils/gitHostError";
import { useRecentCommits } from "./hooks/useRecentCommits";

/** Máximo que acepta el mount-server v2 en `?limit=`. Traemos el batch entero
 *  para que el filtro client-side del Autocomplete tenga con qué trabajar. */
const MAX_LIMIT = 50;

export interface SelectorCommitProps {
  serviceSlug: string;
  /** Nombre de la rama del repo tal cual va al param `branch=` del BE
   *  (local `master` o remoto `origin/foo`). null → placeholder. */
  branch: string | null;
  /** Worktree desde el que se lee. Default `canonical`. */
  worktree?: string;
  selectedSha: string | null;
  onSelectSha: (sha: string) => void;
}

/** Autocomplete searchable de commits de una rama. Filtra client-side por
 *  short SHA + subject + author. Los local-only (`in_remote===false`) siguen
 *  visibles pero deshabilitados con chip warning — regla del §13 addendum
 *  del CLAUDE.md (null/undefined NO bloquea; sólo false explícito). */
export function SelectorCommit({
  serviceSlug,
  branch,
  worktree = CANONICAL_WORKTREE_LABEL,
  selectedSha,
  onSelectSha,
}: SelectorCommitProps) {
  const commitsQuery = useRecentCommits(serviceSlug, {
    worktree,
    branch: branch ?? undefined,
    limit: MAX_LIMIT,
    enabled: !!branch,
  });

  if (!branch) {
    return (
      <p className="text-xs text-default-500 italic px-1">
        Elegí una rama arriba para buscar commits.
      </p>
    );
  }

  if (commitsQuery.isError) {
    return <CommitsError error={commitsQuery.error} />;
  }

  const commits = commitsQuery.data?.commits ?? [];
  // `selectedKey` del Autocomplete matchea por igualdad estricta contra el
  // `key` que le damos al item. El caller puede tener un short de 7 (preset
  // desde build) o un full SHA — reducimos a la key real cuando `shaMatches`
  // confirma que apuntan al mismo commit.
  const selectedKey = selectedSha
    ? commits.find((c) => shaMatches(c.sha, selectedSha))?.sha ?? null
    : null;
  const disabledKeys = commits
    .filter((c) => c.in_remote === false)
    .map((c) => c.sha);

  return (
    <div className="flex flex-col gap-1">
      <Autocomplete
        size="sm"
        variant="bordered"
        label="Commit"
        placeholder="Buscar por SHA, subject o autor…"
        isLoading={commitsQuery.isPending}
        isVirtualized={false}
        defaultItems={commits}
        selectedKey={selectedKey}
        disabledKeys={disabledKeys}
        onSelectionChange={(key) => {
          if (!key) return;
          onSelectSha(String(key));
        }}
        startContent={
          <GitCommit size={14} className="text-default-400" />
        }
        aria-label={`Commits recientes de ${branch}`}
      >
        {(c) => {
          const isLocalOnly = c.in_remote === false;
          return (
            <AutocompleteItem
              key={c.sha}
              textValue={`${c.short} ${c.subject} ${c.author_name}`}
            >
              <div className="flex flex-col gap-0.5 min-w-0">
                <div className="flex items-baseline gap-2 flex-wrap min-w-0">
                  <code className="text-xs text-default-500">{c.short}</code>
                  <span className="text-sm text-foreground truncate">
                    {c.subject}
                  </span>
                  {isLocalOnly && (
                    <Chip
                      size="sm"
                      variant="flat"
                      color="warning"
                      startContent={
                        <AlertTriangle size={11} className="ml-1" />
                      }
                    >
                      sin pushear
                    </Chip>
                  )}
                </div>
                <span className="text-[11px] text-default-500 truncate">
                  {c.author_name} · {formatRelative(c.at)}
                </span>
              </div>
            </AutocompleteItem>
          );
        }}
      </Autocomplete>

      <p className="text-[11px] text-default-500 px-1">
        Mostrando hasta {MAX_LIMIT} commits recientes de la rama. Para SHAs más
        viejos usá el modo <b>Ref manual</b>.
      </p>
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
        El worktree fue borrado. Refrescá la página.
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
  return <ApiErrorMessage error={error} />;
}
