import { Modal, ModalContent } from "@heroui/modal";
import type { ConfigModalView } from "../types/modalView";
import { TeamKindDeleteConfirm } from "./TeamKindDeleteConfirm";
import { TeamKindForm } from "./TeamKindForm";

export interface ConfigModalProps {
  view: ConfigModalView;
  onClose: () => void;
}

export function ConfigModal({ view, onClose }: ConfigModalProps) {
  return (
    <Modal
      isOpen={view !== null}
      onClose={onClose}
      size="2xl"
      scrollBehavior="inside"
    >
      <ModalContent className="max-h-[90vh] flex flex-col overflow-hidden">
        {view?.kind === "create-team-kind" && (
          <TeamKindForm onSuccess={onClose} onCancel={onClose} />
        )}
        {view?.kind === "edit-team-kind" && (
          <TeamKindForm
            initial={view.teamKind}
            onSuccess={onClose}
            onCancel={onClose}
          />
        )}
        {view?.kind === "delete-team-kind" && (
          <TeamKindDeleteConfirm
            teamKind={view.teamKind}
            onSuccess={onClose}
            onCancel={onClose}
          />
        )}
      </ModalContent>
    </Modal>
  );
}
