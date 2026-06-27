import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { ModalBody, ModalFooter, ModalHeader } from "@heroui/modal";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { scopeTypeLabel } from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type { Grant, GrantRevokeResponse, LocalDev } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { resolveDevLabel } from "../../../components/DevName";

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

  // Resolver dev_id → nombre cuando el grant no embebe el objeto.
  const { data: devsList } = useQuery({
    queryKey: ["getListarDevsResolver"],
    queryFn: async () => (
      await mcp.get<LocalDev[]>("/api/management/devs")
    ).data,
    staleTime: 5 * 60 * 1000,
  });
  const devsById = useMemo(() => {
    const map = new Map<number, LocalDev>();
    for (const d of devsList ?? []) {
      if (d) map.set(d.id, d);
    }
    return map;
  }, [devsList]);

  const { label: devLabel } = resolveDevLabel({
    actor: grant.dev,
    devId: grant.dev_id,
    devsById,
  });
  const devEmail = grant.dev?.email ?? devsById.get(grant.dev_id ?? -1)?.email;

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
            <span className="text-sm">
              {devLabel}
              {devEmail && devEmail !== devLabel && (
                <code className="text-xs text-default-500 ml-1">
                  {devEmail}
                </code>
              )}
            </span>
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
