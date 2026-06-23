import { Modal, ModalContent } from "@heroui/modal";
import type { GrantsModalView } from "../types/modalView";
import { GrantCreateForm } from "./GrantCreateForm";
import { GrantRevokeConfirm } from "./GrantRevokeConfirm";

export interface GrantsModalProps {
  view: GrantsModalView;
  onClose: () => void;
}

export function GrantsModal({ view, onClose }: GrantsModalProps) {
  return (
    <Modal
      isOpen={view !== null}
      onClose={onClose}
      size="2xl"
      scrollBehavior="inside"
    >
      <ModalContent className="max-h-[90vh] flex flex-col overflow-hidden">
        {view?.kind === "create" && (
          <GrantCreateForm onSuccess={onClose} onCancel={onClose} />
        )}
        {view?.kind === "revoke" && (
          <GrantRevokeConfirm
            grant={view.grant}
            onSuccess={onClose}
            onCancel={onClose}
          />
        )}
      </ModalContent>
    </Modal>
  );
}
