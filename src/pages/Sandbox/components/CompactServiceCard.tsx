import { ArrowRight, GitMerge } from "lucide-react";
import type { LocalDev, MountBulkRow } from "../../../api/types";
import { CANONICAL_WORKTREE_LABEL } from "../../../api/types";
import { formatLeaseTtl } from "../utils/formatLeaseTtl";
import type { ServiceRow } from "./ServiceRow";

export interface CompactServiceCardProps {
  row: ServiceRow;
  isSelected: boolean;
  devsById: Map<number, LocalDev>;
  onClick: () => void;
}

/** Card compacta para el sidebar del layout master-detail de /sandbox.
 *  Prioriza densidad y legibilidad rápida: slug + name en 2 líneas, status
 *  dot arriba a la derecha, y una micro-línea con el estado clave
 *  (applied_label + holder + TTL + cola). Muestra chip cross-link a
 *  Pipeline cuando este service tiene un feature_job activo. Sin padding
 *  excesivo. */
export function CompactServiceCard(
  { row, isSelected, devsById, onClick }: CompactServiceCardProps,
) {
  const { service, mount } = row;
  const status = statusOf(mount);
  const meta = STATUS_META[status];
  const isInitialized = mount?.initialized ?? false;

  return (
    <button
      type="button"
      role="option"
      aria-selected={isSelected}
      onClick={onClick}
      className={
        "w-full text-left px-3 py-2 flex flex-col gap-1 " +
        "border-l-2 transition-colors focus:outline-none " +
        "focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset " +
        (isSelected
          ? "border-l-primary bg-primary-50 text-foreground"
          : "border-l-transparent hover:bg-default-100 text-foreground")
      }
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <code className="text-xs font-semibold text-foreground block truncate">
            {service.slug}
          </code>
          <span className="text-xs text-default-500 block truncate">
            {service.name || "Service sin nombre"}
          </span>
        </div>
        <span
          title={meta.label}
          aria-label={meta.label}
          className={`inline-block w-2 h-2 rounded-full flex-shrink-0 mt-1 ${meta.dot}`}
        />
      </div>

      {isInitialized ? (
        <CompactStatusLine mount={mount!} devsById={devsById} />
      ) : (
        <span className="text-[10px] text-default-500 uppercase tracking-wide">
          No inicializado
        </span>
      )}

      {row.linkedFeatureJob && (
        <div className="flex items-center gap-1 text-[10px] text-secondary-700">
          <GitMerge size={10} aria-hidden />
          <span className="truncate">
            Auto-feature #{row.linkedFeatureJob.id}
            {" · "}
            plan #{row.linkedFeatureJob.plan_id}
          </span>
        </div>
      )}
    </button>
  );
}

interface CompactStatusLineProps {
  mount: MountBulkRow;
  devsById: Map<number, LocalDev>;
}

function CompactStatusLine({ mount, devsById }: CompactStatusLineProps) {
  const applied = mount.applied_label ?? CANONICAL_WORKTREE_LABEL;
  const isCanonical = applied === CANONICAL_WORKTREE_LABEL;
  const holder = mount.held_by_dev_id != null
    ? devsById.get(mount.held_by_dev_id)
    : null;

  return (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px]">
      {isCanonical ? (
        <code className="text-success-700">canonical</code>
      ) : (
        <span className="inline-flex items-center gap-0.5">
          <code className="text-default-500">canonical</code>
          <ArrowRight size={10} className="text-default-400" aria-hidden />
          <code className="text-warning-700">{applied}</code>
        </span>
      )}
      {holder && (
        <span className="text-default-500 truncate">
          · {holder.name || holder.email}
        </span>
      )}
      {mount.expires_in_sec != null && (
        <span className="text-default-500">
          · {formatLeaseTtl(mount.expires_in_sec)}
        </span>
      )}
      {mount.queue_length > 0 && (
        <span className="text-warning-600">· cola {mount.queue_length}</span>
      )}
    </div>
  );
}

type CardStatus = "canonical" | "leased" | "queued" | "uninitialized";

function statusOf(mount: MountBulkRow | null): CardStatus {
  if (!mount || !mount.initialized) return "uninitialized";
  if (mount.queue_length > 0) return "queued";
  if (mount.held_by_dev_id != null) return "leased";
  return "canonical";
}

const STATUS_META: Record<CardStatus, { dot: string; label: string }> = {
  canonical:     { dot: "bg-success",     label: "Canonical, libre" },
  leased:        { dot: "bg-warning",     label: "Lease activo" },
  queued:        { dot: "bg-danger",      label: "Con cola" },
  uninitialized: { dot: "bg-default-300", label: "No inicializado" },
};
