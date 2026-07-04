import { Chip } from "@heroui/chip";
import { useEffect, useState } from "react";
import type { LocalDev, MountState } from "../../../api/types";
import { DevName } from "../../../components/DevName";
import { formatLeaseTtl } from "../utils/formatLeaseTtl";

export interface MountStatusCardProps {
  mount: MountState;
  devsById: Map<number, LocalDev>;
}

export function MountStatusCard({ mount, devsById }: MountStatusCardProps) {
  // Countdown local del TTL. Reinicia cuando cambia el snapshot base (post
  // refetch del padre). Sin re-query — el server redondea en el próximo GET.
  const expiresInSec = mount.expires_in_sec;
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

  const hasLease = mount.held_by_dev_id != null;

  return (
    <div className="border border-divider rounded-lg p-4 space-y-3 bg-content1">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs uppercase text-default-500 font-semibold tracking-wide">
            Label activo
          </span>
          <code className="text-sm text-foreground bg-default-100 rounded px-1.5 py-0.5">
            {mount.applied_label}
          </code>
          {!hasLease && (
            <Chip size="sm" variant="flat" color="default">Sin lease</Chip>
          )}
          {hasLease && remaining === 0 && (
            <Chip size="sm" variant="flat" color="danger">Expirado</Chip>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="space-y-0.5">
          <p className="text-xs uppercase text-default-500 font-semibold tracking-wide">
            Holder
          </p>
          {hasLease ? (
            <DevName devId={mount.held_by_dev_id} devsById={devsById} />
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
            {mount.worktrees.length}{" "}
            <span className="text-default-500 text-xs">
              ({mount.worktrees.join(", ") || "vacío"})
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
