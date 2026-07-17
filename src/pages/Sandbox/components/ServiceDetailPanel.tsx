import { useQuery } from "@tanstack/react-query";
import { mcp } from "../../../api/managementClient";
import type { MountState } from "../../../api/types";
import { SandboxActionStrip } from "./SandboxActionStrip";
import { ServiceDetailTabs, type ServiceDetailTab } from "./ServiceDetailTabs";

/** Cache dedup: mismo queryKey + params que el `mountQuery` de
 *  `ServiceDetailTabs` — el fetch se hace UNA vez y ambos consumidores leen la
 *  misma cache. `staleTime` alto porque el detail panel no es la fuente de
 *  actualización; los mutations que impactan mount invalidan explícitamente. */
const MOUNT_STALE_MS = 5 * 60 * 1000;

export interface ServiceDetailPanelProps {
  serviceSlug: string;
  initialTab?: ServiceDetailTab;
  onClose: () => void;
  onRequestMount: (mount: MountState) => void;
  onCreateWorktree: (mount: MountState) => void;
  onNavigateToPipeline?: () => void;
}

/** Panel in-page del detalle del sandbox de un service. Master-detail:
 *  vive al lado del sidebar de cards compactas, sin tapar el resto del
 *  layout.
 *
 *  Header con action strip icon-only (patrón proyecto): Cambiar branch,
 *  Reclamar, Nuevo worktree, Renovar, Liberar, Cerrar. El resto del detalle
 *  se organiza en tabs (`ServiceDetailTabs`) — Resumen / Worktrees / Commits
 *  / Historial / Cola / Pipeline. */
export function ServiceDetailPanel(
  {
    serviceSlug, initialTab, onClose,
    onRequestMount, onCreateWorktree, onNavigateToPipeline,
  }: ServiceDetailPanelProps,
) {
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

  return (
    <section
      aria-label={`Detalle del sandbox de ${serviceSlug}`}
      className="flex flex-col h-full min-h-0 bg-content1"
    >
      <header className="flex flex-col gap-2 px-4 py-3 border-b border-divider flex-shrink-0">
        <div className="min-w-0">
          <code className="text-base font-semibold text-foreground block truncate">
            {serviceSlug}
          </code>
          <span className="text-xs text-default-500 block">
            Sandbox — estado del mount, worktrees, historial y cola.
          </span>
        </div>
        <SandboxActionStrip
          serviceSlug={serviceSlug}
          mount={mountQuery.data ?? null}
          onRequestMount={onRequestMount}
          onCreateWorktree={onCreateWorktree}
          onClose={onClose}
        />
      </header>

      <div className="flex-1 min-h-0 overflow-hidden px-4 pt-2 pb-3">
        <ServiceDetailTabs
          serviceSlug={serviceSlug}
          initialTab={initialTab}
          onRequestMount={onRequestMount}
          onCreateWorktree={onCreateWorktree}
          onNavigateToPipeline={onNavigateToPipeline}
        />
      </div>
    </section>
  );
}
