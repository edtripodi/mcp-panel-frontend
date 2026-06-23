import { Modal, ModalContent } from "@heroui/modal";
import type { TeamsModalView } from "../types/modalView";
import { TeamCreateForm } from "./TeamCreateForm";
import { TeamDetail } from "./TeamDetail";

export interface TeamsModalProps {
  view: TeamsModalView;
  onClose: () => void;
}

function getSize(view: TeamsModalView): "lg" | "3xl" {
  if (view?.kind === "detail") return "3xl";
  return "lg";
}

export function TeamsModal({ view, onClose }: TeamsModalProps) {
  return (
    <Modal
      isOpen={view !== null}
      onClose={onClose}
      size={getSize(view)}
      scrollBehavior="inside"
    >
      <ModalContent className="max-h-[90vh] flex flex-col overflow-hidden">
        {view?.kind === "create" && (
          <TeamCreateForm onSuccess={onClose} onCancel={onClose} />
        )}
        {view?.kind === "detail" && (
          <TeamDetail slug={view.slug} onClose={onClose} />
        )}
      </ModalContent>
    </Modal>
  );
}
