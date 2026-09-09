import { Button } from "@heroui/button";
import {
  Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
} from "@heroui/modal";
import { ApiErrorMessage } from "../../components/ApiErrorMessage";

export interface ArchiveAndFreshModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  isPending: boolean;
  error?: unknown;
  /** Si true, muestra copy de "archivar la actual" — hay conv activa que
   *  queda obfuscada. Si false, es solo "empezar una nueva" (nada que
   *  archivar). */
  hasActiveConversation: boolean;
}

/** Modal de confirmación compartido entre el botón de la lista y el del
 *  header. Confirma la creación de una nueva conversación (obfuscando la
 *  activa previa server-side si la hay). */
export function ArchiveAndFreshModal({
  isOpen,
  onClose,
  onConfirm,
  isPending,
  error,
  hasActiveConversation,
}: ArchiveAndFreshModalProps) {
  const title = hasActiveConversation
    ? "Archivar y empezar fresco"
    : "Nueva conversación";
  const subtitle = hasActiveConversation
    ? "La conversación actual queda archivada (visible en el histórico, read-only) y el supervisor arranca una nueva con contexto limpio."
    : "El supervisor arranca una nueva conversación con contexto limpio.";
  const confirmLabel = hasActiveConversation
    ? "Archivar y empezar"
    : "Empezar";

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (isPending) return;
        onClose();
      }}
      size="md"
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span>{title}</span>
          <span className="text-xs text-default-500 font-normal">
            {subtitle}
          </span>
        </ModalHeader>
        <ModalBody className="space-y-2">
          <div className="rounded-md bg-warning-50 border border-warning-200 px-3 py-2 text-xs text-warning-700">
            La sesión WS del server cachea el conversation_id por hasta 1
            minuto. Después de archivar podés ver "Sincronizando
            conversación…" en el input por un rato hasta que el supervisor
            tome la nueva. Si tenés apuro, recargá la página después.
          </div>
          {error != null && <ApiErrorMessage error={error} />}
        </ModalBody>
        <ModalFooter className="py-2">
          <Button
            size="sm"
            variant="light"
            onPress={onClose}
            isDisabled={isPending}
          >
            Volver
          </Button>
          <Button
            size="sm"
            color="warning"
            isLoading={isPending}
            isDisabled={isPending}
            onPress={onConfirm}
          >
            {confirmLabel}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
