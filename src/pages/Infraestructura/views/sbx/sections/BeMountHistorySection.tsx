import type { LocalDev } from "../../../../../api/types";
import { MountRecentActivityBlock } from "../../../../Sandbox/components/MountRecentActivityBlock";

interface Props {
  serviceSlug: string;
  devsById: Map<number, LocalDev>;
  onOpenHistory: () => void;
}

/** Últimos 5 eventos de `mount/history` con link "Ver todo" que abre el
 *  drawer con `history` key. Reusa `MountRecentActivityBlock` — mismo
 *  bloque que consume `ServiceDetailTabs` (dedup automático de la
 *  queryKey `["getMountHistory", serviceSlug]`). */
export function BeMountHistorySection({
  serviceSlug,
  devsById,
  onOpenHistory,
}: Props) {
  return (
    <section aria-labelledby="be-history-heading" className="space-y-2">
      <h3
        id="be-history-heading"
        className="text-xs font-semibold text-default-700 uppercase tracking-wide"
      >
        Historial de eventos mount
      </h3>
      <MountRecentActivityBlock
        serviceSlug={serviceSlug}
        devsById={devsById}
        onOpenHistory={onOpenHistory}
      />
    </section>
  );
}
