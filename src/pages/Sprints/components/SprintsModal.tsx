import { Modal, ModalContent } from "@heroui/modal";
import type { SprintsModalView } from "../types/modalView";
import { SprintCreateForm } from "./SprintCreateForm";
import { SprintDetail } from "./SprintDetail";

export interface SprintsModalProps {
  view: SprintsModalView;
  onClose: () => void;
}

function getSize(view: SprintsModalView): "2xl" | "3xl" {
  return view?.kind === "detail" ? "3xl" : "2xl";
}

export function SprintsModal({ view, onClose }: SprintsModalProps) {
  const isDetail = view?.kind === "detail";
  return (
    <Modal
      isOpen={view !== null}
      onClose={onClose}
      size={getSize(view)}
      scrollBehavior="inside"
    >
      <ModalContent
        className={
          isDetail
            ? "h-[85vh] flex flex-col overflow-hidden"
            : "max-h-[90vh] flex flex-col overflow-hidden"
        }
      >
        {view?.kind === "create" && (
          <SprintCreateForm onSuccess={onClose} onCancel={onClose} />
        )}
        {view?.kind === "detail" && (
          <SprintDetail sprintId={view.sprintId} onClose={onClose} />
        )}
      </ModalContent>
    </Modal>
  );
}
