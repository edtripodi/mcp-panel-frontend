import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/modal";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";

/** Firma mínima del token que necesita el modal: `id` para revocar, `name`
 *  para el copy. Cabe tanto un `HostToken` completo (fila de la tabla) como
 *  la `suggestion` del 409 `too_many_tokens` (Fase 5), que sólo trae esos
 *  dos campos. */
export interface RevokeTarget {
  id: number;
  name: string;
}

export interface RevokeHostTokenModalProps {
  isOpen: boolean;
  token: RevokeTarget | null;
  isPending: boolean;
  error: unknown;
  onCancel: () => void;
  onConfirm: () => void;
}

/** Confirmación de revoke. Sin distinción entre vivo y expirado — revocar
 *  un expirado también tiene sentido para limpiar la lista, y no daña.
 *  El 404 (idempotencia hacia afuera cuando ya estaba revocado) lo trata
 *  el `mutationFn` del padre como éxito, así que este modal sólo ve
 *  errores reales (500, red caída, etc.). */
export function RevokeHostTokenModal({
  isOpen,
  token,
  isPending,
  error,
  onCancel,
  onConfirm,
}: RevokeHostTokenModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onCancel}
      isDismissable={!isPending}
      hideCloseButton={isPending}
    >
      <ModalContent>
        <ModalHeader>Revocar token</ModalHeader>
        <ModalBody className="gap-3">
          <p className="text-sm text-default-600">
            Vas a revocar el token{" "}
            {token?.name ? (
              <Chip size="sm" variant="flat">
                {token.name}
              </Chip>
            ) : (
              <span className="italic text-default-400">sin nombre</span>
            )}
            . Cualquier máquina que lo esté usando va a perder la conexión
            al MCP en el próximo request.
          </p>
          {!!error && <ApiErrorMessage error={error} />}
        </ModalBody>
        <ModalFooter>
          <Button
            size="sm"
            variant="light"
            onPress={onCancel}
            isDisabled={isPending}
          >
            Cancelar
          </Button>
          <Button
            size="sm"
            color="danger"
            variant="flat"
            isLoading={isPending}
            isDisabled={!token}
            onPress={onConfirm}
          >
            Revocar
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
