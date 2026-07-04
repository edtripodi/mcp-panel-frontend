import { Button } from "@heroui/button";
import { Checkbox } from "@heroui/checkbox";
import { Chip } from "@heroui/chip";
import { Input } from "@heroui/input";
import {
  Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
} from "@heroui/modal";
import { Select, SelectItem } from "@heroui/select";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import { mountPriorityLabel } from "../../../api/labels";
import type {
  MountPrioritySlug, MountState, RequestMountBody, RequestMountResponse,
} from "../../../api/types";
import {
  CANONICAL_WORKTREE_LABEL, MOUNT_PRIORITY_SLUGS, MOUNT_PRIORITY_VALUES,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import { setLeaseToken } from "../utils/leaseTokenStorage";
import { canPreempt } from "../utils/mountCaps";

export interface RequestMountModalProps {
  serviceSlug: string;
  mount: MountState;
  onClose: () => void;
}

interface FormState {
  label: string;
  priority: MountPrioritySlug;
  preempt: boolean;
  sourcePlanId: string;
}

export function RequestMountModal(
  { serviceSlug, mount, onClose }: RequestMountModalProps,
) {
  const { has } = useWorkspace();
  const qc = useQueryClient();
  const preemptAllowed = canPreempt(has, serviceSlug);

  // Un único useState por regla 6. Seed del label: si el sandbox está en
  // canonical, arrancamos vacío; si ya hay un label activo, sugerimos otro
  // con prefijo del email para no chocar.
  const [form, setForm] = useState<FormState>({
    label: mount.applied_label === CANONICAL_WORKTREE_LABEL
      ? ""
      : "",
    priority: "med",
    preempt: false,
    sourcePlanId: "",
  });
  const patch = (p: Partial<FormState>) =>
    setForm((prev) => ({ ...prev, ...p }));

  const mutation = useMutation<
    RequestMountResponse, unknown, void
  >({
    mutationFn: async () => {
      const parsedPlanId = form.sourcePlanId.trim()
        ? Number.parseInt(form.sourcePlanId, 10)
        : null;
      const body: RequestMountBody = {
        label: form.label.trim(),
        priority: MOUNT_PRIORITY_VALUES[form.priority],
        preempt: form.preempt,
        source_plan_id: Number.isFinite(parsedPlanId) ? parsedPlanId : null,
      };
      const res = await mcp.post<RequestMountResponse>(
        `/api/management/services/${serviceSlug}/mount`,
        body,
      );
      return res.data;
    },
    onSuccess: (data) => {
      if (data.state === "granted") {
        setLeaseToken(serviceSlug, data.lease_token);
      }
      qc.invalidateQueries({ queryKey: ["getMountState", serviceSlug] });
      onClose();
    },
  });

  const canSubmit = form.label.trim().length > 0 && !mutation.isPending;

  return (
    <Modal isOpen size="md" onClose={onClose} isDismissable={!mutation.isPending}>
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span>Reclamar sandbox de <code className="text-sm">{serviceSlug}</code></span>
          <span className="text-xs text-default-500 font-normal">
            Estado actual: label <code>{mount.applied_label}</code>
            {mount.held_by_dev_id != null && ", con lease activo"}.
          </span>
        </ModalHeader>
        <ModalBody className="space-y-3">
          <Input
            size="sm"
            label="Label del worktree"
            placeholder="ej: fix-1234"
            value={form.label}
            onValueChange={(v) => patch({ label: v })}
            isRequired
            description="Debe ser un worktree que exista o vaya a existir en el sandbox."
          />
          <Select
            size="sm"
            label="Prioridad"
            selectedKeys={new Set([form.priority])}
            onSelectionChange={(keys) => {
              const first = Array.from(keys as Set<string>)[0];
              if (first) patch({ priority: first as MountPrioritySlug });
            }}
          >
            {MOUNT_PRIORITY_SLUGS.map((p) => (
              <SelectItem key={p}>{mountPriorityLabel(p)}</SelectItem>
            ))}
          </Select>
          <Input
            size="sm"
            type="number"
            label="source_plan_id"
            placeholder="Opcional — plan que motiva el mount"
            value={form.sourcePlanId}
            onValueChange={(v) => patch({ sourcePlanId: v })}
          />
          <div className="space-y-1">
            <Checkbox
              size="sm"
              isSelected={form.preempt}
              isDisabled={!preemptAllowed}
              onValueChange={(v) => patch({ preempt: v })}
            >
              Preemptar al holder actual
            </Checkbox>
            {!preemptAllowed && (
              <p className="text-xs text-default-500">
                No tenés capability <code>override_mount</code> sobre este
                service — no podés preemptar.
              </p>
            )}
            {preemptAllowed && form.preempt && (
              <Chip size="sm" variant="flat" color="danger">
                Al holder actual le van a matar el lease
              </Chip>
            )}
          </div>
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
            Cancelar
          </Button>
          <Button
            size="sm"
            color="primary"
            isDisabled={!canSubmit}
            isLoading={mutation.isPending}
            onPress={() => mutation.mutate()}
          >
            Reclamar
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
