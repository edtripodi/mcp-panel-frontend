import { Modal, ModalContent } from "@heroui/modal";
import type { PipelineModalView } from "../types/modalView";
import { PipelineModalBody } from "./PipelineModalBody";

export interface PipelineModalProps {
  view: PipelineModalView;
  onClose: () => void;
  /** Pivotea a otro view sobre el mismo job (detalle → acción → detalle). */
  onSetView: (next: PipelineModalView) => void;
}

/** Modal único de /pipeline — switchea contenido según `view.kind`
 *  (CLAUDE.md regla 6). Renderer tonto: no fetchea (cada detalle resuelve su
 *  job por id). Las acciones vuelven al detalle al cerrar. El case-switch
 *  vive en `PipelineModalBody` para poder reusarlo desde PlansModal cuando
 *  el chooser del chip Pipeline elige "Abrir aquí". */
export function PipelineModal({ view, onClose, onSetView }: PipelineModalProps) {
  return (
    <Modal
      isOpen={view !== null}
      onClose={onClose}
      size="3xl"
      scrollBehavior="inside"
    >
      <ModalContent className="h-[85vh] max-w-[57.6rem] flex flex-col overflow-hidden">
        <PipelineModalBody
          view={view}
          onClose={onClose}
          onSetView={onSetView}
        />
      </ModalContent>
    </Modal>
  );
}
