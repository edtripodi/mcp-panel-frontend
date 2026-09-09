import { Button } from "@heroui/button";
import { Input } from "@heroui/input";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/modal";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type {
  BeProdStatusItem,
  MigrationsLiveResponse,
} from "../../../../../../api/types";
import { ApiErrorMessage } from "../../../../../../components/ApiErrorMessage";
import { useThrottleCountdown } from "../../../../../../lib/useThrottleCountdown";
import { MigrationsPendingList } from "../tabs/MigrationsPendingList";
import { useMigrateMutation } from "../hooks/useMigrateMutation";

interface Props {
  item: BeProdStatusItem;
  onClose: () => void;
  /** Callback cuando el hook aceptó la orden (202). El caller abre el
   *  `BeDeployProgressModal` con el `remote_deploy_id`. */
  onQueued: (remoteDeployId: number) => void;
}

/** Confirm modal del `POST /migrate`. Muestra pending del cache de
 *  `useServiceMigrations` si el user ya cargó live drift en el drawer —
 *  si no, mensaje neutro (sin fetchear on-mount: el endpoint es caro,
 *  no querés detonar 4s cada vez que apretás el botón). */
export function MigrateConfirmModal({ item, onClose, onQueued }: Props) {
  const qc = useQueryClient();
  const [version, setVersion] = useState("");

  const { mutation, deadlineMs } = useMigrateMutation({
    serviceSlug: item.service_slug,
    onQueued: (res) => {
      if (res.remote_deploy_id != null) onQueued(res.remote_deploy_id);
    },
  });

  const throttle = useThrottleCountdown(deadlineMs);

  // Leemos el cache si el user ya visitó el drawer live; NO fetcheamos.
  const cached = qc.getQueryData<MigrationsLiveResponse>([
    "getServiceMigrations",
    item.service_slug,
  ]);
  const project = cached?.projects[0] ?? null;
  const hasPendingInCache =
    project !== null &&
    project.ok &&
    Object.keys(project.pending).length > 0;

  const currentVersion = item.remote?.current_version ?? null;

  return (
    <Modal
      isOpen
      size="md"
      onClose={onClose}
      isDismissable={!mutation.isPending}
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span>Migrar {item.service_slug}</span>
          {currentVersion && (
            <span className="text-xs text-default-500 font-normal font-mono">
              versión corriendo: {currentVersion}
            </span>
          )}
        </ModalHeader>
        <ModalBody className="flex flex-col gap-4">
          <Input
            size="sm"
            label="Versión (opcional)"
            placeholder={currentVersion ?? "vacío = versión corriendo"}
            value={version}
            onValueChange={setVersion}
            description="Vacío = la versión desplegada en .deploy-history del hook. Forzar otra sólo para casos puntuales."
            isDisabled={mutation.isPending}
          />

          {hasPendingInCache && project ? (
            <div className="rounded-md border border-default-200 bg-default-50 p-3">
              <MigrationsPendingList pending={project.pending} />
            </div>
          ) : (
            <p className="text-xs text-default-500 italic">
              Cargá "Migraciones (live)" en el detalle para ver qué migraciones
              se aplicarían antes de confirmar.
            </p>
          )}

          <div className="rounded-md border border-warning-200 bg-warning-50 p-3 text-xs text-warning-800">
            Ejecuta <code>manage.py migrate</code> en producción real. No hay
            rollback automático de migraciones — si fallan, tocan a mano en el
            repo.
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
            color="warning"
            onPress={() =>
              mutation.mutate(version.trim() ? { version: version.trim() } : {})
            }
            isDisabled={throttle.disabled || mutation.isPending}
            isLoading={mutation.isPending}
          >
            {throttle.disabled
              ? `Reintentar en ${throttle.secondsLeft}s`
              : "Migrar"}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
