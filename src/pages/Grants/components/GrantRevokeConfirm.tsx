import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { ModalBody, ModalFooter, ModalHeader } from "@heroui/modal";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { scopeTypeLabel } from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type { Grant, GrantRevokeResponse } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";

export interface GrantRevokeConfirmProps {
  grant: Grant;
  onSuccess: () => void;
  onCancel: () => void;
}

export function GrantRevokeConfirm({
  grant, onSuccess, onCancel,
}: GrantRevokeConfirmProps) {
  const qc = useQueryClient();

  const revoke = useMutation({
    mutationFn: async () => (
      await mcp.delete<GrantRevokeResponse>(
        `/api/management/grants/${grant.id}`,
      )
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarGrants"] });
      qc.invalidateQueries({ queryKey: ["getDevGrants"] });
      qc.invalidateQueries({ queryKey: ["getDevCapabilities"] });
      onSuccess();
    },
  });

  return (
    <>
      <ModalHeader className="flex flex-col gap-1">
        <span>Revocar grant</span>
        <span className="text-xs text-default-500 font-normal">
          La capability deja de aplicar en el próximo request del dev. Si
          tenía TTL, igual podés esperar a que expire en lugar de revocar.
        </span>
      </ModalHeader>
      <ModalBody className="space-y-3">
        <div className="border border-default-200 rounded-md p-3 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-default-500">Dev:</span>
            {grant.dev ? (
              <span className="text-sm">
                {grant.dev.name ?? grant.dev.email}{" "}
                <code className="text-xs text-default-500">
                  {grant.dev.email}
                </code>
              </span>
            ) : (
              <code className="text-xs text-default-500">
                dev #{grant.dev_id ?? "?"}
              </code>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-default-500">Capability:</span>
            <Chip size="sm" variant="flat" color="primary">
              {grant.capability}
            </Chip>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-default-500">Scope:</span>
            <code className="text-xs">
              {scopeTypeLabel(grant.scope_type)}: {grant.scope_id}
            </code>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-default-500">Expira:</span>
            <span className="text-xs text-default-700">
              {grant.expires_at ?? "Permanente"}
            </span>
          </div>
        </div>
        {revoke.isError && <ApiErrorMessage error={revoke.error} />}
      </ModalBody>
      <ModalFooter>
        <Button size="sm" variant="light" onPress={onCancel}>
          Cancelar
        </Button>
        <Button
          size="sm"
          color="danger"
          isLoading={revoke.isPending}
          onPress={() => revoke.mutate()}
        >
          Revocar
        </Button>
      </ModalFooter>
    </>
  );
}
