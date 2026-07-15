import { Modal, ModalContent } from "@heroui/modal";
import type { PipelineJob } from "../../Sandbox/components/CompactJobCard";
import { PipelineDetailPanel } from "../../Sandbox/components/PipelineDetailPanel";
import type { PipelineDetailVariant } from "../../Sandbox/components/PipelineDetailPanel";
import type { PipelineModalView } from "../types/modalView";

export interface PipelineJobDetailModalProps {
  /** Job seleccionado — `null` cierra el modal. */
  selection: PipelineJob | null;
  onClose: () => void;
  /** Sube al padre para abrir el `PipelineModal` de acción
   *  (design_approve / feature_merge / feature_requeue). Se apila encima. */
  onOpenAction: (view: PipelineModalView) => void;
  /** Sube al padre para abrir el modal del plan asociado (`PlansModal` con
   *  `view={kind:"detail", planId}`). Se apila encima. */
  onOpenPlan?: (planId: number) => void;
  variant?: PipelineDetailVariant;
}

/** Modal que envuelve `PipelineDetailPanel`. Reemplaza el layout master-detail
 *  cuando la sección Pipeline vive embebida en Bugs/FRs/Directivas — el
 *  listado pasa a ser una tabla/cards y el detalle se abre acá.
 *
 *  Stacking pattern:
 *  - Layer 1 (este modal): abre desde row click de la tabla/cards.
 *  - Layer 2: `PipelineModal` (acciones) o `PlansModal` (detalle plan),
 *    ambos gestionados por el padre — se apilan encima sin desmontar este. */
export function PipelineJobDetailModal({
  selection, onClose, onOpenAction, onOpenPlan, variant = "management",
}: PipelineJobDetailModalProps) {
  return (
    <Modal
      isOpen={selection !== null}
      onClose={onClose}
      size="5xl"
      scrollBehavior="inside"
    >
      <ModalContent className="h-[85vh] flex flex-col overflow-hidden">
        {selection && (
          <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
            <PipelineDetailPanel
              selection={selection}
              onClose={onClose}
              onOpenAction={onOpenAction}
              onOpenPlan={onOpenPlan}
              variant={variant}
            />
          </div>
        )}
      </ModalContent>
    </Modal>
  );
}
