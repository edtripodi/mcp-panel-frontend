import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { GitBranch } from "lucide-react";
import {
  CANONICAL_WORKTREE_LABEL,
  normalizeMountWorktrees,
  type MountState,
} from "../../../../../api/types";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";
import { formatDateTime } from "../../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../../Sandbox/utils/formatRelative";

interface Props {
  mount: MountState;
  onOpenDrawer: (key: string) => void;
}

/** Bloque destacado del canonical branch — la fuente de verdad del BE.
 *  Encabezado visual del detail panel: ref + SHA short (tooltip full) +
 *  commit subject + autor + dirty. Chip "aplicada ahora" cuando
 *  `mount.applied_label === "canonical"` (o sea, sin lease activo). */
export function BeCanonicalSection({ mount, onOpenDrawer }: Props) {
  const worktrees = normalizeMountWorktrees(mount);
  const canonical =
    worktrees.find((wt) => wt.label === CANONICAL_WORKTREE_LABEL) ??
    worktrees.find((wt) => wt.kind === "canonical") ??
    null;

  if (!canonical) {
    return (
      <section className="rounded-md border border-warning-200 bg-warning-50 p-3 text-xs text-warning-800">
        No hay canonical worktree registrado para este backend.
      </section>
    );
  }

  const isApplied = mount.applied_label === canonical.label;
  const git = canonical.git;
  const ref = git?.ref ?? canonical.branch ?? null;

  return (
    <section
      aria-labelledby="be-canonical-heading"
      className="rounded-md border border-primary-200 bg-primary-50/40 p-4 space-y-2"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-1.5">
            <GitBranch size={14} className="text-primary flex-shrink-0" />
            <h3
              id="be-canonical-heading"
              className="text-[11px] font-semibold text-primary uppercase tracking-wide"
            >
              Canonical
            </h3>
            {isApplied && (
              <Chip size="sm" color="success" variant="flat">
                aplicada ahora
              </Chip>
            )}
            {git?.dirty && (
              <Chip size="sm" color="warning" variant="flat">
                dirty
              </Chip>
            )}
          </div>
          <div className="flex items-center gap-2 text-sm min-w-0">
            <code className="font-mono text-foreground truncate">
              {ref ?? "—"}
            </code>
            {git?.head_short && (
              <AppTooltip
                variant="action"
                title={git.head_sha ?? git.head_short}
                placement="top"
              >
                <code className="text-xs text-default-500 cursor-help">
                  {git.head_short}
                </code>
              </AppTooltip>
            )}
          </div>
          {git?.head_subject && (
            <p className="text-xs text-default-700 mt-1.5 line-clamp-2">
              {git.head_subject}
            </p>
          )}
          {(git?.head_author || git?.head_at) && (
            <p className="text-[11px] text-default-400 mt-1">
              {git.head_author ?? "?"}
              {git.head_at && (
                <>
                  {" · "}
                  <AppTooltip
                    variant="action"
                    title={formatDateTime(git.head_at)}
                    placement="top"
                  >
                    <span className="cursor-help">
                      {formatRelative(git.head_at)}
                    </span>
                  </AppTooltip>
                </>
              )}
            </p>
          )}
          {!git && (
            <p className="text-[11px] text-default-500 mt-1 italic">
              Host git ↯ — sin datos enriquecidos.
            </p>
          )}
        </div>
        <Button
          size="sm"
          variant="light"
          color="primary"
          onPress={() => onOpenDrawer(`wt:${canonical.label}`)}
        >
          Ver diff
        </Button>
      </div>
    </section>
  );
}
