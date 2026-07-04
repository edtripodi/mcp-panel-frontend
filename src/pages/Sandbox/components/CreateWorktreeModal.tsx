import { Button } from "@heroui/button";
import { Input } from "@heroui/input";
import {
  Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
} from "@heroui/modal";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import type {
  CreateWorktreeBody, WorktreeOpResponse,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";

export interface CreateWorktreeModalProps {
  serviceSlug: string;
  existingLabels: string[];
  onClose: () => void;
}

interface FormState {
  ref: string;
  label: string;
}

export function CreateWorktreeModal(
  { serviceSlug, existingLabels, onClose }: CreateWorktreeModalProps,
) {
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>({ ref: "origin/main", label: "" });
  const patch = (p: Partial<FormState>) =>
    setForm((prev) => ({ ...prev, ...p }));

  const mutation = useMutation<WorktreeOpResponse, unknown, void>({
    mutationFn: async () => {
      const body: CreateWorktreeBody = {
        ref: form.ref.trim(),
        label: form.label.trim(),
      };
      const res = await mcp.post<WorktreeOpResponse>(
        `/api/management/services/${serviceSlug}/worktrees`,
        body,
      );
      return res.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getMountState", serviceSlug] });
    },
  });

  const trimmedLabel = form.label.trim();
  const labelExists = existingLabels.includes(trimmedLabel);
  const canSubmit =
    form.ref.trim().length > 0
    && trimmedLabel.length > 0
    && !labelExists
    && !mutation.isPending;

  return (
    <Modal isOpen size="md" onClose={onClose} isDismissable={!mutation.isPending}>
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span>Crear worktree en <code className="text-sm">{serviceSlug}</code></span>
          <span className="text-xs text-default-500 font-normal">
            Asíncrono — el ops_worker drena el job en unos segundos.
          </span>
        </ModalHeader>
        <ModalBody className="space-y-3">
          <Input
            size="sm"
            label="Ref base"
            placeholder="ej: origin/main"
            value={form.ref}
            onValueChange={(v) => patch({ ref: v })}
            isRequired
            description="Ref git desde donde se hace el checkout aislado."
          />
          <Input
            size="sm"
            label="Label del worktree"
            placeholder="ej: giuli-work"
            value={form.label}
            onValueChange={(v) => patch({ label: v })}
            isRequired
            errorMessage={labelExists ? "Ya existe un worktree con ese label" : undefined}
            isInvalid={labelExists}
          />
          {mutation.data != null && (
            <div className="rounded-md bg-success-50 border border-success-200 p-2 text-xs text-success-700 space-y-0.5">
              <p>
                <b>ops_job #{mutation.data.ops_job_id}</b> — {mutation.data.kind} ({mutation.data.status})
              </p>
              <p>
                Refrescá el detalle en unos segundos para ver el worktree en la lista.
              </p>
            </div>
          )}
          {mutation.error != null && (
            <ApiErrorMessage error={mutation.error} />
          )}
        </ModalBody>
        <ModalFooter>
          <Button
            size="sm"
            variant="light"
            onPress={onClose}
            isDisabled={mutation.isPending}
          >
            {mutation.data != null ? "Cerrar" : "Cancelar"}
          </Button>
          <Button
            size="sm"
            color="primary"
            isDisabled={!canSubmit}
            isLoading={mutation.isPending}
            onPress={() => mutation.mutate()}
          >
            Encolar creación
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
