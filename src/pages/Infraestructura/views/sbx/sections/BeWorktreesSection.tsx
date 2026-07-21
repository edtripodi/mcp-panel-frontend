import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Clock, Plus } from "lucide-react";
import {
  CANONICAL_WORKTREE_LABEL,
  normalizeMountWorktrees,
  type FeatureJob,
  type LocalDev,
  type MountState,
  type MountWorktreeItem,
} from "../../../../../api/types";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";
import { mountLeaseColor } from "../../../types/beStatusColors";
import { formatDateTime } from "../../../../Plans/utils/formatDateTime";
import { formatRelative } from "../../../../Sandbox/utils/formatRelative";
import { BeWorktreeTimelineStrip } from "../charts/BeWorktreeTimelineStrip";

interface Props {
  mount: MountState;
  devsById: Map<number, LocalDev>;
  /** Feature job activo del service (no del worktree — el BE hoy no linkea
   *  jobs a worktree específico, solo a service). El badge se muestra en
   *  el worktree APPLIED para inferir "es este el que está trabajando el
   *  job". */
  linkedFeatureJob: FeatureJob | null;
  onCreateWorktree: () => void;
  onOpenDrawer: (key: string) => void;
}

/** Cards apiladas de worktrees non-canonical. El worktree APPLIED va
 *  primero con borde `success` (highlighted). Cada card muestra ref, SHA
 *  short, commit subject, holder + TTL si tiene lease, chip dirty, badge
 *  del feature job si es el applied. */
export function BeWorktreesSection({
  mount,
  devsById,
  linkedFeatureJob,
  onCreateWorktree,
  onOpenDrawer,
}: Props) {
  const worktrees = normalizeMountWorktrees(mount);
  const nonCanonical = worktrees.filter(
    (wt) => wt.label !== CANONICAL_WORKTREE_LABEL && wt.kind !== "canonical",
  );
  const appliedLabel = mount.applied_label ?? null;

  const sorted = [...nonCanonical].sort((a, b) => {
    if (a.label === appliedLabel) return -1;
    if (b.label === appliedLabel) return 1;
    return (b.last_mounted_at ?? "").localeCompare(a.last_mounted_at ?? "");
  });

  const holderName = mount.lease?.held_by_dev_id
    ? (devsById.get(mount.lease.held_by_dev_id)?.name ?? null)
    : null;
  const heldByKind = mount.lease?.held_by_kind ?? null;
  const expiresInSec = mount.lease?.expires_in_sec ?? null;

  return (
    <section aria-labelledby="be-worktrees-heading" className="space-y-2">
      <div className="flex items-center justify-between">
        <h3
          id="be-worktrees-heading"
          className="text-xs font-semibold text-default-700 uppercase tracking-wide"
        >
          Worktrees activos ({nonCanonical.length})
        </h3>
        <Button
          size="sm"
          variant="light"
          startContent={<Plus size={14} />}
          onPress={onCreateWorktree}
        >
          Nuevo worktree
        </Button>
      </div>

      {sorted.length === 0 ? (
        <p className="text-xs text-default-500 border border-dashed border-divider rounded-md p-4 text-center">
          Sin worktrees activos. Solo el canonical.
        </p>
      ) : (
        <>
          <BeWorktreeTimelineStrip
            worktrees={worktrees}
            appliedLabel={appliedLabel}
          />
          <ul className="flex flex-col gap-2">
          {sorted.map((wt) => {
            const isApplied = wt.label === appliedLabel;
            return (
              <li key={wt.label}>
                <WorktreeCard
                  wt={wt}
                  isApplied={isApplied}
                  holderName={isApplied ? holderName : null}
                  heldByKind={isApplied ? heldByKind : null}
                  expiresInSec={isApplied ? expiresInSec : null}
                  linkedFeatureJob={isApplied ? linkedFeatureJob : null}
                  onOpenDrawer={() => onOpenDrawer(`wt:${wt.label}`)}
                />
              </li>
            );
          })}
          </ul>
        </>
      )}
    </section>
  );
}

// ---- WorktreeCard ------------------------------------------------

interface WorktreeCardProps {
  wt: MountWorktreeItem;
  isApplied: boolean;
  holderName: string | null;
  heldByKind: string | null;
  expiresInSec: number | null;
  linkedFeatureJob: FeatureJob | null;
  onOpenDrawer: () => void;
}

function WorktreeCard({
  wt,
  isApplied,
  holderName,
  heldByKind,
  expiresInSec,
  linkedFeatureJob,
  onOpenDrawer,
}: WorktreeCardProps) {
  const git = wt.git;
  const ref = git?.ref ?? wt.branch ?? null;
  const border = isApplied
    ? "border-success-200 bg-success-50/40"
    : "border-default-200";

  return (
    <article
      aria-label={`Worktree ${wt.label}`}
      className={`rounded-md border ${border} p-3 space-y-1.5`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-0.5 flex-wrap">
            <code className="text-sm font-mono font-medium text-foreground truncate">
              {wt.label}
            </code>
            {isApplied && (
              <Chip size="sm" color="success" variant="flat">
                aplicado
              </Chip>
            )}
            {git?.dirty && (
              <Chip size="sm" color="warning" variant="flat">
                dirty
              </Chip>
            )}
          </div>
          <div className="flex items-center gap-2 text-xs text-default-500 min-w-0">
            {ref && (
              <code className="text-default-700 truncate">{ref}</code>
            )}
            {git?.head_short && (
              <AppTooltip
                variant="action"
                title={git.head_sha ?? git.head_short}
                placement="top"
              >
                <code className="text-[11px] cursor-help">
                  {git.head_short}
                </code>
              </AppTooltip>
            )}
          </div>
          {git?.head_subject && (
            <p className="text-xs text-default-700 mt-1 line-clamp-1">
              {git.head_subject}
            </p>
          )}
          {(git?.head_author || git?.head_at) && (
            <p className="text-[11px] text-default-400 mt-0.5">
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
        </div>
        <Button size="sm" variant="light" onPress={onOpenDrawer}>
          Ver diff
        </Button>
      </div>

      {(holderName || linkedFeatureJob) && (
        <div className="flex items-center gap-2 pt-1.5 border-t border-divider flex-wrap text-[11px]">
          {holderName && (
            <Chip
              size="sm"
              color={mountLeaseColor(heldByKind)}
              variant="flat"
            >
              {holderName}
              {heldByKind === "autofix" ? " (bot)" : ""}
            </Chip>
          )}
          {expiresInSec != null && expiresInSec > 0 && (
            <span className="inline-flex items-center gap-1 text-default-500">
              <Clock size={11} />
              {formatTtl(expiresInSec)}
            </span>
          )}
          {linkedFeatureJob && (
            <Chip size="sm" color="primary" variant="flat">
              FJ #{linkedFeatureJob.id}
              {linkedFeatureJob.plan_id
                ? ` · plan #${linkedFeatureJob.plan_id}`
                : ""}
              {" · "}
              {linkedFeatureJob.status}
            </Chip>
          )}
        </div>
      )}
    </article>
  );
}

function formatTtl(sec: number): string {
  if (sec < 60) return `${sec}s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m`;
  return `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m`;
}
