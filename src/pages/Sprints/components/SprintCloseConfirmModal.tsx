import { Button } from "@heroui/button";
import { Textarea } from "@heroui/input";
import {
  Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
} from "@heroui/modal";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { SprintLite } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";

export type SprintCloseAction = "close" | "cancel";

export interface SprintCloseConfirmModalProps {
  sprint: SprintLite;
  /** Null = modal cerrado. */
  action: SprintCloseAction | null;
  onClose: () => void;
}

/** Modal de confirmación apilado sobre el detail modal. Pide
 *  `closed_reason_md` y dispara POST /sprints/{id}/close|cancel según
 *  `action`. */
export function SprintCloseConfirmModal({
  sprint, action, onClose,
}: SprintCloseConfirmModalProps) {
  const qc = useQueryClient();
  const [reason, setReason] = useState("");

  const mut = useMutation({
    mutationFn: async (args: {
      reason: string; action: SprintCloseAction;
    }) => (
      await mcp.post<SprintLite>(
        `/api/management/sprints/${sprint.id}/${args.action}`,
        { closed_reason_md: args.reason },
      )
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getSprint", sprint.id] });
      qc.invalidateQueries({ queryKey: ["getListarSprints"] });
      qc.invalidateQueries({ queryKey: ["getListarMisSprints"] });
      qc.invalidateQueries({ queryKey: ["getSprintEvents", sprint.id] });
      handleClose();
    },
  });

  const handleClose = () => {
    setReason("");
    mut.reset();
    onClose();
  };

  const isOpen = action !== null;
  const isClose = action === "close";

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      size="lg"
      scrollBehavior="inside"
    >
      <ModalContent className="max-h-[90vh] flex flex-col overflow-hidden">
        <ModalHeader className="flex flex-col gap-1 flex-shrink-0">
          <span>{isClose ? "Cerrar sprint" : "Cancelar sprint"}</span>
          <span className="text-xs text-default-500 font-normal">
            {isClose
              ? "El sprint queda marcado como completado. Plans linkeados siguen apuntando al sprint para trazabilidad."
              : "Se descarta el sprint sin marcarlo como completado. La acción es irreversible."}
          </span>
        </ModalHeader>
        <ModalBody className="space-y-2 overflow-y-auto">
          <Textarea
            size="sm"
            variant="bordered"
            label="Motivo (markdown)"
            isRequired
            minRows={3}
            maxRows={8}
            value={reason}
            onValueChange={setReason}
            description="Resumen breve. Queda visible para todo el team."
          />
          {mut.isError && <ApiErrorMessage error={mut.error} />}
        </ModalBody>
        <ModalFooter className="flex-shrink-0 py-2">
          <Button size="sm" variant="light" onPress={handleClose}>
            Volver
          </Button>
          <Button
            size="sm"
            color={isClose ? "warning" : "danger"}
            isDisabled={reason.trim() === ""}
            isLoading={mut.isPending}
            onPress={() => {
              if (action == null) return;
              mut.mutate({ reason: reason.trim(), action });
            }}
          >
            Confirmar
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
