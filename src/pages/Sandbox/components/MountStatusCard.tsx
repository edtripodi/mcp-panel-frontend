import { Chip } from "@heroui/chip";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  normalizeMountWorktrees,
  type LocalDev,
  type MountLastFlip,
  type MountState,
} from "../../../api/types";
import { DevName } from "../../../components/DevName";
import { formatLeaseTtl } from "../utils/formatLeaseTtl";
import { WorktreeActivityTimeline } from "./WorktreeActivityTimeline";

export interface MountStatusCardProps {
  mount: MountState;
  devsById: Map<number, LocalDev>;
}

const HOLDER_KIND_LABELS: Record<string, string> = {
  dev: "Dev",
  autofix: "Auto-fixer",
  free: "Libre",
};

export function MountStatusCard({ mount, devsById }: MountStatusCardProps) {
  const lease = mount.lease ?? null;
  const holderId = lease?.held_by_dev_id ?? mount.held_by_dev_id ?? null;
  const heldByMe = lease?.held_by_me ?? false;
  const holderKind = lease?.held_by_kind ?? null;
  const expiresInSec = lease?.expires_in_sec ?? mount.expires_in_sec ?? null;

  // Countdown local del TTL. Reinicia cuando cambia el snapshot base (post
  // refetch del padre). Sin re-query — el server redondea en el próximo GET.
  const [remaining, setRemaining] = useState<number | null>(expiresInSec);

  useEffect(() => {
    if (expiresInSec == null) {
      setRemaining(null);
      return;
    }
    const expiryAt = Date.now() + expiresInSec * 1000;
    setRemaining(expiresInSec);
    const id = window.setInterval(() => {
      const secs = Math.max(0, Math.floor((expiryAt - Date.now()) / 1000));
      setRemaining(secs);
      if (secs === 0) window.clearInterval(id);
    }, 1000);
    return () => window.clearInterval(id);
  }, [expiresInSec]);

  const hasLease = holderId != null;
  const lastFlip = mount.last_flip ?? null;
  const lastFlipError = lastFlip?.error ?? null;
  const worktrees = useMemo(
    () => normalizeMountWorktrees(mount),
    [mount],
  );
  const worktreeLabels = useMemo(
    () => worktrees.map((wt) => wt.label),
    [worktrees],
  );
  // "Quién tocó este sandbox" (directive #1839): timeline con todos los
  // worktrees ordenados por head_at. Se oculta silenciosamente si ninguno
  // tiene git enrich (daemon offline / mount sin worktrees).
  const anyGitActivity = useMemo(
    () => worktrees.some((w) => w.git?.head_at != null),
    [worktrees],
  );

  return (
    <div className="border border-divider rounded-lg p-4 space-y-3 bg-content1">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs uppercase text-default-500 font-semibold tracking-wide">
            Label activo
          </span>
          <code className="text-sm text-foreground bg-default-100 rounded px-1.5 py-0.5">
            {mount.applied_label ?? "—"}
          </code>
          {!hasLease && (
            <Chip size="sm" variant="flat" color="default">Sin lease</Chip>
          )}
          {hasLease && lease?.expired && (
            <Chip size="sm" variant="flat" color="danger">Expirado</Chip>
          )}
          {hasLease && !lease?.expired && remaining === 0 && (
            <Chip size="sm" variant="flat" color="danger">Expirado</Chip>
          )}
          {heldByMe && (
            <Chip size="sm" variant="flat" color="primary">Lo tenés vos</Chip>
          )}
          {holderKind === "autofix" && !heldByMe && (
            <Chip size="sm" variant="flat" color="warning">Auto-fixer</Chip>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="space-y-0.5">
          <p className="text-xs uppercase text-default-500 font-semibold tracking-wide">
            Holder
          </p>
          {hasLease ? (
            <div className="flex items-center gap-2 flex-wrap">
              <DevName devId={holderId} devsById={devsById} />
              {holderKind && HOLDER_KIND_LABELS[holderKind] && !heldByMe && (
                <span className="text-xs text-default-500">
                  ({HOLDER_KIND_LABELS[holderKind]})
                </span>
              )}
            </div>
          ) : (
            <span className="text-sm text-default-500">Nadie</span>
          )}
        </div>
        <div className="space-y-0.5">
          <p className="text-xs uppercase text-default-500 font-semibold tracking-wide">
            TTL restante
          </p>
          <p className="text-sm text-foreground">
            {formatLeaseTtl(remaining)}
          </p>
        </div>
        <div className="space-y-0.5">
          <p className="text-xs uppercase text-default-500 font-semibold tracking-wide">
            Worktrees
          </p>
          <p className="text-sm text-foreground">
            {worktreeLabels.length}{" "}
            <span className="text-default-500 text-xs">
              ({worktreeLabels.join(", ") || "vacío"})
            </span>
          </p>
        </div>
      </div>

      {anyGitActivity && (
        <WorktreeActivityTimeline
          worktrees={worktrees}
          appliedLabel={mount.applied_label ?? null}
          variant="full"
        />
      )}

      {lastFlip && <LastFlipRow flip={lastFlip} />}

      {lastFlipError && (
        <div className="flex gap-2 rounded-md border border-danger-200 bg-danger-50 p-2">
          <AlertTriangle size={14} className="text-danger shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-xs text-danger font-medium">
              Última operación falló
            </p>
            <p className="text-xs text-default-700 break-words">
              {lastFlipError}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function LastFlipRow({ flip }: { flip: MountLastFlip }) {
  const relative = formatRelative(flip.finished_at);
  const StatusIcon =
    flip.status === "done"
      ? CheckCircle2
      : flip.status === "running"
        ? Loader2
        : AlertTriangle;
  const statusColor =
    flip.status === "done"
      ? "text-success"
      : flip.status === "running"
        ? "text-primary"
        : "text-danger";
  return (
    <div className="border-t border-divider pt-2 space-y-0.5">
      <p className="text-xs uppercase text-default-500 font-semibold tracking-wide">
        Última operación
      </p>
      <div className="flex items-center gap-2 flex-wrap">
        <StatusIcon
          size={14}
          className={
            statusColor + (flip.status === "running" ? " animate-spin" : "")
          }
        />
        <code className="text-xs text-foreground bg-default-100 rounded px-1.5 py-0.5">
          {flip.label}
        </code>
        <span className="text-xs text-default-500">
          {statusLabel(flip.status)} · {relative}
        </span>
      </div>
    </div>
  );
}

function statusLabel(status: MountLastFlip["status"]): string {
  switch (status) {
    case "done":
      return "completada";
    case "running":
      return "en curso";
    case "failed":
      return "falló";
    default:
      return status;
  }
}

function formatRelative(iso: string | null): string {
  if (!iso) return "sin timestamp";
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return "timestamp inválido";
  const diffSec = Math.floor((Date.now() - then) / 1000);
  if (diffSec < 0) return "en el futuro";
  if (diffSec < 60) return `hace ${diffSec}s`;
  if (diffSec < 3600) return `hace ${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86400) return `hace ${Math.floor(diffSec / 3600)}h`;
  return `hace ${Math.floor(diffSec / 86400)}d`;
}
