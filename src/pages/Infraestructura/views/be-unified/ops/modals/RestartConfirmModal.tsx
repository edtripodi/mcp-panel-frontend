import { Button } from "@heroui/button";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/modal";
import { Select, SelectItem } from "@heroui/select";
import { useState } from "react";
import type { BeProdStatusItem } from "../../../../../../api/types";
import { ApiErrorMessage } from "../../../../../../components/ApiErrorMessage";
import { useThrottleCountdown } from "../../../../../../lib/useThrottleCountdown";
import { useRestartMutation } from "../hooks/useRestartMutation";
import { EXEC_SERVICES } from "./execPresets";

interface Props {
  item: BeProdStatusItem;
  onClose: () => void;
  onQueued: (remoteDeployId: number) => void;
}

/** Confirm modal del `POST /restart`. Selector multi de servicios del
 *  compose (reutiliza `EXEC_SERVICES` del preset — la lista real por
 *  proyecto no la expone el BE). Vacío = todo el compose (restart total). */
export function RestartConfirmModal({ item, onClose, onQueued }: Props) {
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const { mutation, deadlineMs } = useRestartMutation({
    serviceSlug: item.service_slug,
    onQueued: (res) => {
      if (res.remote_deploy_id != null) onQueued(res.remote_deploy_id);
    },
  });

  const throttle = useThrottleCountdown(deadlineMs);

  const handleConfirm = () => {
    const services = Array.from(selected);
    mutation.mutate(services.length > 0 ? { services } : {});
  };

  return (
    <Modal
      isOpen
      size="md"
      onClose={onClose}
      isDismissable={!mutation.isPending}
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span>Reiniciar {item.service_slug}</span>
          {item.remote?.current_version && (
            <span className="text-xs text-default-500 font-normal font-mono">
              versión corriendo: {item.remote.current_version}
            </span>
          )}
        </ModalHeader>
        <ModalBody className="flex flex-col gap-4">
          <Select
            size="sm"
            label="Servicios del compose (opcional)"
            placeholder="Ninguno seleccionado = restart total"
            selectionMode="multiple"
            selectedKeys={selected}
            onSelectionChange={(keys) =>
              setSelected(new Set(keys as Set<string>))
            }
            isDisabled={mutation.isPending}
            description="Sin selección = compose restart de todo. Con selección = sólo esos servicios."
          >
            {EXEC_SERVICES.map((s) => (
              <SelectItem key={s} textValue={s}>
                {s}
              </SelectItem>
            ))}
          </Select>

          <div className="rounded-md border border-warning-200 bg-warning-50 p-3 text-xs text-warning-800">
            <code>docker compose restart</code> en producción real. Downtime
            típico 5–30s por servicio; no toca imágenes, DB ni migraciones.
          </div>

          {mutation.error != null && <ApiErrorMessage error={mutation.error} />}
        </ModalBody>
        <ModalFooter>
          <Button
            size="sm"
            variant="light"
            onPress={onClose}
            isDisabled={mutation.isPending}
          >
            Cancelar
          </Button>
          <Button
            size="sm"
            color="secondary"
            onPress={handleConfirm}
            isDisabled={throttle.disabled || mutation.isPending}
            isLoading={mutation.isPending}
          >
            {throttle.disabled
              ? `Reintentar en ${throttle.secondsLeft}s`
              : "Reiniciar"}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
