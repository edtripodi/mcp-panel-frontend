import { Button } from "@heroui/button";
import { X } from "lucide-react";
import type { MountState } from "../../../api/types";
import { ServiceDetailTabs, type ServiceDetailTab } from "./ServiceDetailTabs";

export interface ServiceDetailPanelProps {
  serviceSlug: string;
  initialTab?: ServiceDetailTab;
  onClose: () => void;
  onRequestMount: (mount: MountState) => void;
  onCreateWorktree: (mount: MountState) => void;
  onNavigateToPipeline?: () => void;
}

/** Panel in-page del detalle del sandbox de un service. Reemplaza al
 *  `ServiceDetailDrawer` (drawer overlay con backdrop) por un split
 *  master-detail: el detalle vive al lado del sidebar de cards
 *  compactas, sin tapar el resto del layout.
 *
 *  Sin paddings extra: el header y el contenido usan el mismo `px` que
 *  el resto del `Card` de la vista, y el `ServiceDetailTabs` (que ya es
 *  agnóstico al contenedor — CLAUDE.md regla 18) aprovecha todo el
 *  ancho disponible. */
export function ServiceDetailPanel(
  {
    serviceSlug, initialTab, onClose,
    onRequestMount, onCreateWorktree, onNavigateToPipeline,
  }: ServiceDetailPanelProps,
) {
  return (
    <section
      aria-label={`Detalle del sandbox de ${serviceSlug}`}
      className="flex flex-col h-full min-h-0 bg-content1"
    >
      <header className="flex items-start justify-between gap-3 px-4 py-3 border-b border-divider flex-shrink-0">
        <div className="min-w-0">
          <code className="text-base font-semibold text-foreground block truncate">
            {serviceSlug}
          </code>
          <span className="text-xs text-default-500 block">
            Sandbox — estado del mount, worktrees, historial y cola.
          </span>
        </div>
        <Button
          isIconOnly
          size="sm"
          variant="light"
          aria-label="Cerrar detalle"
          onPress={onClose}
        >
          <X size={16} />
        </Button>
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
