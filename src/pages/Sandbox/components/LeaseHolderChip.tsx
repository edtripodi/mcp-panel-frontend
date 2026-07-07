import { Timer } from "lucide-react";
import { useEffect, useState } from "react";
import type { LocalDev } from "../../../api/types";
import { DevName } from "../../../components/DevName";
import { formatLeaseTtl } from "../utils/formatLeaseTtl";

export interface LeaseHolderChipProps {
  heldByDevId: number | null;
  expiresInSec: number | null;
  devsById: Map<number, LocalDev>;
}

/** Compact-form del holder + TTL para las cards del grid. Countdown local
 *  (mismo pattern que MountStatusCard); el server redondea en el próximo
 *  refetch. */
export function LeaseHolderChip(
  { heldByDevId, expiresInSec, devsById }: LeaseHolderChipProps,
) {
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

  if (heldByDevId == null) {
    return (
      <div className="flex items-center gap-1.5 text-xs text-default-500">
        <span
          className="inline-block w-1.5 h-1.5 rounded-full bg-default-300"
          aria-hidden
        />
        Sin holder
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 text-xs flex-wrap">
      <DevName devId={heldByDevId} devsById={devsById} />
      <span className="inline-flex items-center gap-1 text-default-500">
        <Timer size={12} aria-hidden />
        {formatLeaseTtl(remaining)}
      </span>
    </div>
  );
}
