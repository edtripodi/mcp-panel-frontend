import { Button } from "@heroui/button";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/modal";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";

export interface BeDeployConfirmModalProps {
  serviceSlug: string;
  version: string;
  onConfirm: () => void;
  onCancel: () => void;
  isPending: boolean;
  error: unknown;
}

/** Confirm modal del deploy a prod de un BE. Compartido por `ProdBeView`
 *  (rollback y "deployar de nuevo" desde el historial) y por
 *  `BeBuildsSection` (deployar la version recién buildeada sin salir de
 *  Sbx/BE). Warning explícito de compose pull + up sin rollback automático. */
export function BeDeployConfirmModal({
  serviceSlug,
  version,
  onConfirm,
  onCancel,
  isPending,
  error,
}: BeDeployConfirmModalProps) {
  return (
    <Modal isOpen size="md" onClose={onCancel}>
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span>Deployar a producción</span>
        </ModalHeader>
        <ModalBody className="space-y-3">
          <p className="text-sm text-default-700">
            Vas a deployar el backend{" "}
            <code className="font-mono">{serviceSlug}</code> con la versión{" "}
            <code className="font-mono">{version}</code> al host de producción
            (10.66.66.1).
          </p>
          <div className="rounded-md border border-warning-200 bg-warning-50 p-3 text-xs text-warning-800">
            Esto ejecuta <code>compose pull</code> +{" "}
            <code>compose up -d --remove-orphans</code> en producción real. No
            hay rollback automático — si falla, tenés que deployar la versión
            anterior manualmente.
          </div>
          {error != null && <ApiErrorMessage error={error} />}
        </ModalBody>
        <ModalFooter>
          <Button size="sm" variant="light" onPress={onCancel}>
            Cancelar
          </Button>
          <Button
            size="sm"
            color="warning"
            onPress={onConfirm}
            isLoading={isPending}
          >
            Deployar
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
