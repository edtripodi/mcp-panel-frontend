import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Play, RotateCw, Square } from "lucide-react";
import { mcp } from "../../../api/managementClient";
import type {
  LeaseTokenBody, MountState, ReleaseMountResponse, RenewMountResponse,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import {
  clearLeaseToken, getLeaseToken,
} from "../utils/leaseTokenStorage";
import { canMount } from "../utils/mountCaps";

export interface MountActionsBarProps {
  serviceSlug: string;
  mount: MountState;
  onRequestMount: () => void;
}

export function MountActionsBar(
  { serviceSlug, mount, onRequestMount }: MountActionsBarProps,
) {
  const { has, workspace } = useWorkspace();
  const qc = useQueryClient();
  const mountAllowed = canMount(has, serviceSlug);

  // `useQuery` para tokenPresent: reactivo a cambios de la sesión y no
  // depende de un re-render externo cuando el lease cambia de manos.
  const tokenQuery = useQuery({
    queryKey: ["mountLeaseToken", serviceSlug],
    queryFn: () => getLeaseToken(serviceSlug) ?? null,
    staleTime: 0,
  });
  const hasStoredToken = Boolean(tokenQuery.data);

  const renewMutation = useMutation<RenewMountResponse, unknown, void>({
    mutationFn: async () => {
      const token = getLeaseToken(serviceSlug);
      if (!token) throw new Error("No hay lease_token guardado en la sesión");
      const body: LeaseTokenBody = { lease_token: token };
      const res = await mcp.post<RenewMountResponse>(
        `/api/management/services/${serviceSlug}/mount/renew`,
        body,
      );
      return res.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getMountState", serviceSlug] });
    },
  });

  const releaseMutation = useMutation<ReleaseMountResponse, unknown, void>({
    mutationFn: async () => {
      const token = getLeaseToken(serviceSlug);
      if (!token) throw new Error("No hay lease_token guardado en la sesión");
      const body: LeaseTokenBody = { lease_token: token };
      const res = await mcp.post<ReleaseMountResponse>(
        `/api/management/services/${serviceSlug}/mount/release`,
        body,
      );
      return res.data;
    },
    onSuccess: () => {
      clearLeaseToken(serviceSlug);
      qc.invalidateQueries({ queryKey: ["mountLeaseToken", serviceSlug] });
      qc.invalidateQueries({ queryKey: ["getMountState", serviceSlug] });
    },
  });

  if (!mountAllowed) {
    return (
      <Chip size="sm" variant="flat" color="default">
        Sin capability <code>mount_sandbox</code> — solo lectura
      </Chip>
    );
  }

  const isFree = mount.held_by_dev_id == null;
  const isHeldByMe = mount.held_by_dev_id === workspace.me.id;
  const requestLabel = isFree
    ? "Reclamar"
    : isHeldByMe ? "Reclamar otro label" : "Encolar";

  const err = renewMutation.error ?? releaseMutation.error;

  return (
    <div className="space-y-2">
      {err != null && <ApiErrorMessage error={err} />}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          color="primary"
          variant="flat"
          startContent={<Play size={14} />}
          onPress={onRequestMount}
        >
          {requestLabel}
        </Button>
        <Button
          size="sm"
          variant="flat"
          startContent={<RotateCw size={14} />}
          isDisabled={!hasStoredToken}
          isLoading={renewMutation.isPending}
          onPress={() => renewMutation.mutate()}
        >
          Renovar
        </Button>
        <Button
          size="sm"
          color="danger"
          variant="flat"
          startContent={<Square size={14} />}
          isDisabled={!hasStoredToken}
          isLoading={releaseMutation.isPending}
          onPress={() => releaseMutation.mutate()}
        >
          Liberar
        </Button>
        {!hasStoredToken && !isFree && (
          <span className="text-xs text-default-500 self-center">
            Renovar / Liberar requieren un lease_token de esta sesión.
          </span>
        )}
      </div>
    </div>
  );
}
