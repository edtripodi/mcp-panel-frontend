import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { useMemo, useState } from "react";
import { AUTO_FIXER_DEV_ID } from "../../../../api/constants";
import { mcp } from "../../../../api/managementClient";
import type { LocalDev, ProgressEntry } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { CopyButton } from "../../../../components/CopyButton";
import { DevName, resolveDevLabel } from "../../../../components/DevName";
import { MarkdownView } from "../../../../components/MarkdownView";
import { formatDateTime } from "../../utils/formatDateTime";

export interface PlanProgressTabProps {
  /** Array crudo del `PlanFull.progress` — puede llegar `undefined` si el
   *  backend todavía no expone el campo (rollout aditivo). */
  progress: ProgressEntry[] | undefined;
}

export function PlanProgressTab({ progress }: PlanProgressTabProps) {
  const { data: devsList, isLoading: devsLoading, error: devsError } = useQuery({
    queryKey: ["getListarDevsResolver"],
    queryFn: async () => (
      await mcp.get<LocalDev[]>("/api/management/devs")
    ).data,
    staleTime: 5 * 60 * 1000,
  });

  const devsById = useMemo(() => {
    const map = new Map<number, LocalDev>();
    for (const d of devsList ?? []) {
      if (d) map.set(d.id, d);
    }
    return map;
  }, [devsList]);

  const sorted = useMemo(() => {
    if (!progress || progress.length === 0) return [];
    return [...progress].sort((a, b) => a.id - b.id);
  }, [progress]);

  // Trackeamos ids COLAPSADOS (invertido) para que las entradas nuevas
  // aparezcan expandidas por default sin necesidad de sincronizar el set
  // cuando el array crece.
  const [collapsedIds, setCollapsedIds] = useState<Set<number>>(new Set());

  const toggle = (id: number) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (devsLoading) return <Spinner size="sm" label="Cargando resoluciones…" />;
  if (devsError) return <ApiErrorMessage error={devsError} />;

  if (sorted.length === 0) {
    return (
      <p className="text-default-500">
        Este plan todavía no tiene resoluciones registradas.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <CopyButton
          text={buildProgressText(sorted, devsById)}
          label="Copiar resoluciones"
          tooltip="Copiar todas las resoluciones como markdown"
        />
      </div>
      <ol className="space-y-4">
        {sorted.map((entry) => (
          <ProgressEntryItem
            key={entry.id}
            entry={entry}
            devsById={devsById}
            isOpen={!collapsedIds.has(entry.id)}
            onToggle={() => toggle(entry.id)}
          />
        ))}
      </ol>
    </div>
  );
}

function buildProgressText(
  entries: ProgressEntry[],
  devsById: Map<number, LocalDev>,
): string {
  return entries.map((e) => {
    const visibility = e.visibility === "internal" ? "Interno" : "Público";
    const { label, isBot } = resolveDevLabel({
      devId: e.author_dev_id,
      devsById,
    });
    const author = isBot ? `🤖 ${label}` : label;
    const date = formatDateTime(e.created_at);
    const blocks: string[] = [
      `### Resolución #${e.id} — ${visibility} — ${author} — ${date}`,
      e.body_md?.trim() || "_(Resolución sin contenido escrito)_",
    ];
    const git: string[] = [];
    if (e.git_branch) git.push(`Rama: ${e.git_branch}`);
    if (e.git_head_sha) git.push(`SHA: ${e.git_head_sha.slice(0, 7)}`);
    if (git.length) blocks.push(git.join(" · "));
    return blocks.join("\n\n");
  }).join("\n\n---\n\n");
}

interface ProgressEntryItemProps {
  entry: ProgressEntry;
  devsById: Map<number, LocalDev>;
  isOpen: boolean;
  onToggle: () => void;
}

/** Deriva un título corto del `body_md` mirando la primera línea. Stripea
 *  cualquier prefijo de heading markdown (`#`, `##`, …). Devuelve string
 *  vacío si el body es null/vacío para que el header no renderice el slot. */
function extractTitle(bodyMd: string | null | undefined): string {
  if (!bodyMd) return "";
  const firstLine = bodyMd.split("\n", 1)[0] ?? "";
  return firstLine.replace(/^#+\s*/, "").trim();
}

function ProgressEntryItem({
  entry,
  devsById,
  isOpen,
  onToggle,
}: ProgressEntryItemProps) {
  const isInternal = entry.visibility === "internal";
  const isBot = entry.author_dev_id === AUTO_FIXER_DEV_ID;
  const hasGitInfo = entry.git_branch != null || entry.git_head_sha != null;
  const title = extractTitle(entry.body_md);

  const wrapperClass = isInternal
    ? "border-l-2 border-warning-300 bg-warning-50/40 pl-4 py-2 rounded-r"
    : "border-l-2 border-success-300 pl-4 py-2";
  const contentId = `progress-content-${entry.id}`;

  return (
    <li className={wrapperClass}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-controls={contentId}
        className="flex w-full flex-wrap items-center gap-2 text-left"
      >
        <ChevronDown
          size={14}
          className={
            "text-default-500 transition-transform " + (
              isOpen ? "rotate-0" : "-rotate-90"
            )
          }
          aria-hidden
        />
        <Chip
          size="sm"
          variant="flat"
          color={isInternal ? "warning" : "success"}
        >
          {isInternal ? "Interno" : "Público"}
        </Chip>
        {isBot ? (
          <Chip size="sm" variant="flat" color="secondary">
            🤖 Auto-fixer
          </Chip>
        ) : (
          <span className="text-xs text-default-700">
            <DevName devId={entry.author_dev_id} devsById={devsById} />
          </span>
        )}
        {title && (
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
            {title}
          </span>
        )}
        <span className="text-xs text-default-500">
          {formatDateTime(entry.created_at)}
        </span>
      </button>

      {isOpen && (
        <div id={contentId}>
          <div className="mt-2">
            {entry.body_md?.trim() ? (
              <MarkdownView source={entry.body_md} />
            ) : (
              <p className="text-sm text-default-500">
                Resolución sin contenido escrito.
              </p>
            )}
          </div>

          {hasGitInfo && (
            <div className="flex flex-wrap gap-2 mt-2 text-xs">
              {entry.git_branch && (
                <Chip size="sm" variant="flat">
                  Rama:{" "}
                  <span className="font-mono">{entry.git_branch}</span>
                </Chip>
              )}
              {entry.git_head_sha && (
                <Chip size="sm" variant="flat">
                  SHA:{" "}
                  <span className="font-mono">
                    {entry.git_head_sha.slice(0, 7)}
                  </span>
                </Chip>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}
