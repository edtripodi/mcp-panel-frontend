import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import {
  Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
} from "@heroui/modal";
import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { useState } from "react";
import { promoteProdMount } from "../../../api/prodRegistry";
import type { PromoteProdMountResponse } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";

export interface ProdConfirmPromoteModalProps {
  fpSlug: string;
  imageRepo: string;
  currentTag: string | null;
  targetTag: string;
  /** true sólo cuando el target es más viejo que el current. El caller lo
   *  computa comparando `pushed_at` — el modal no tiene contexto del
   *  ordering del registry. */
  isRollback: boolean;
  /** Se llama cuando el POST devolvió `status='requested'` con `remote_mount_id`.
   *  El parent switchea el modal a `mount-progress` con ese id. */
  onConfirmed: (remoteMountId: number) => void;
  onCancel: () => void;
}

/** Modal de confirmación de una promoción a prod. Contiene la mutation
 *  `promoteProdMount`. Distingue dos tipos de "error":
 *  - `mutation.error` (4xx/5xx del cliente axios): ApiErrorMessage inline.
 *  - `response.status === 'request_failed'` (200 con status semántico, ver
 *    gotcha del endpoint): mensaje inline con el `detail`. */
export function ProdConfirmPromoteModal({
  fpSlug,
  imageRepo,
  currentTag,
  targetTag,
  isRollback,
  onConfirmed,
  onCancel,
}: ProdConfirmPromoteModalProps) {
  const [requestFailedDetail, setRequestFailedDetail] = useState<string | null>(
    null,
  );

  const mutation = useMutation({
    mutationFn: () =>
      promoteProdMount({ repo: imageRepo, tag: targetTag }),
    onSuccess: (res: PromoteProdMountResponse) => {
      if (res.status === "request_failed") {
        setRequestFailedDetail(res.detail ?? "El mount-server rechazó la orden.");
        return;
      }
      if (res.remote_mount_id != null) {
        onConfirmed(res.remote_mount_id);
        return;
      }
      // 200 con status inesperado — no bloqueamos al user pero no seguimos.
      setRequestFailedDetail(
        `Respuesta inesperada del servidor (status=${res.status}, sin remote_mount_id).`,
      );
    },
  });

  const handleConfirm = () => {
    setRequestFailedDetail(null);
    mutation.mutate();
  };

  return (
    <Modal
      isOpen
      size="lg"
      onClose={onCancel}
      isDismissable={!mutation.isPending}
      hideCloseButton={mutation.isPending}
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span>Promover a producción</span>
          <span className="text-xs text-default-500 font-normal">
            Cambio real sobre el host de prod (10.66.66.1) — pull + swap del
            contenedor + reload de nginx. Afecta el tráfico en vivo.
          </span>
        </ModalHeader>

        <ModalBody className="space-y-3">
          <div className="rounded-md border border-warning-200 bg-warning-50 p-3 flex items-start gap-2">
            <AlertTriangle
              size={16}
              className="text-warning-700 flex-shrink-0 mt-0.5"
            />
            <span className="text-xs text-warning-800">
              {isRollback
                ? "Rollback: vas a volver a un tag anterior. El tag actual queda accesible en el historial."
                : "Vas a llevar una imagen de sandbox a producción. Confirmá que se probó en sandbox y está lista."}
            </span>
          </div>

          <div className="border border-default-200 rounded-md p-3 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-default-500">FrontendProject:</span>
              <code className="text-xs text-default-700">{fpSlug}</code>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-default-500">Repo:</span>
              <code className="text-xs text-default-700">{imageRepo}</code>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <span className="text-xs text-default-500">Cambio:</span>
              <Chip size="sm" color="default" variant="flat">
                {currentTag ?? "—"}
              </Chip>
              <ArrowRight size={14} className="text-default-500" />
              <Chip size="sm" color="success" variant="flat">
                {targetTag}
              </Chip>
            </div>
          </div>

          {requestFailedDetail && (
            <div className="rounded-md border border-danger-200 bg-danger-50 p-3 text-xs text-danger-800">
              <span className="font-medium">El mount-server rechazó la orden:</span>
              <span className="block mt-1">{requestFailedDetail}</span>
            </div>
          )}

          {mutation.isError && <ApiErrorMessage error={mutation.error} />}
        </ModalBody>

        <ModalFooter>
          <Button
            size="sm"
            variant="light"
            onPress={onCancel}
            isDisabled={mutation.isPending}
          >
            Cancelar
          </Button>
          <Button
            size="sm"
            color="success"
            isLoading={mutation.isPending}
            onPress={handleConfirm}
          >
            {isRollback ? "Confirmar rollback" : "Promover"}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
