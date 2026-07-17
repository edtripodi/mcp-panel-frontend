import { Button } from "@heroui/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  GitBranchPlus, Hand, LogOut, RotateCw, X,
} from "lucide-react";
import { mcp } from "../../../api/managementClient";
import type {
  LeaseTokenBody, MountState, ReleaseMountResponse, RenewMountResponse,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import { SwitchWorktreePopover } from "./SwitchWorktreePopover";
import {
  clearLeaseToken, getLeaseToken,
} from "../utils/leaseTokenStorage";
import { canManageWorktree, canMount } from "../utils/mountCaps";

export interface SandboxActionStripProps {
  serviceSlug: string;
  /** null durante la primera carga del mount. Deshabilita en cascada las
   *  acciones que necesitan estado (Cambiar branch / Reclamar / Nuevo
   *  worktree) sin cambiar la altura del header. */
  mount: MountState | null;
  onRequestMount: (mount: MountState) => void;
  onCreateWorktree: (mount: MountState) => void;
  /** Botón X al final. Si no viene, se omite (útil cuando el contenedor tiene
   *  su propia UX de cierre). */
  onClose?: () => void;
}

/** Action strip para el header del detalle de un sandbox: icon-only buttons
 *  + AppTooltip variant="action" siguiendo el pattern del proyecto.
 *
 *  Botones (en orden):
 *   1. Cambiar branch (star, color=primary, popover con lista de worktrees)
 *   2. Reclamar sandbox (abre RequestMountModal con opciones avanzadas)
 *   3. Nuevo worktree (abre CreateWorktreeModal)
 *   4. Renovar lease (mutation directa, gated por lease_token en sesión)
 *   5. Liberar lease (mutation directa, color=danger, ídem)
 *   6. Cerrar (opcional, ml-auto)
 *
 *  Errores de las mutations propias se muestran con `ApiErrorMessage` inline
 *  debajo del strip. Los modales del padre son responsables de sus propios
 *  errores. */
export function SandboxActionStrip({
  serviceSlug, mount, onRequestMount, onCreateWorktree, onClose,
}: SandboxActionStripProps) {
  const { has } = useWorkspace();
  const qc = useQueryClient();
  const mountAllowed = canMount(has, serviceSlug);
  const manageWorktreeAllowed = canManageWorktree(has, serviceSlug);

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
        `/api/management/services/${serviceSlug}/mount/renew`, body,
      );
      return res.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getMountState", serviceSlug] });
      qc.invalidateQueries({ queryKey: ["getMountsBulk"] });
    },
  });

  const releaseMutation = useMutation<ReleaseMountResponse, unknown, void>({
    mutationFn: async () => {
      const token = getLeaseToken(serviceSlug);
      if (!token) throw new Error("No hay lease_token guardado en la sesión");
      const body: LeaseTokenBody = { lease_token: token };
      const res = await mcp.post<ReleaseMountResponse>(
        `/api/management/services/${serviceSlug}/mount/release`, body,
      );
      return res.data;
    },
    onSuccess: () => {
      clearLeaseToken(serviceSlug);
      qc.invalidateQueries({ queryKey: ["mountLeaseToken", serviceSlug] });
      qc.invalidateQueries({ queryKey: ["getMountState", serviceSlug] });
      qc.invalidateQueries({ queryKey: ["getMountsBulk"] });
    },
  });

  const actionError = renewMutation.error ?? releaseMutation.error ?? null;

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-0.5">
        <SwitchWorktreePopover
          serviceSlug={serviceSlug}
          mount={mount}
          onOpenAdvanced={(resolved) => onRequestMount(resolved)}
        />
        <IconAction
          label={
            mountAllowed
              ? "Reclamar sandbox (opciones avanzadas)"
              : "Requiere capability mount_sandbox"
          }
          icon={<Hand size={14} />}
          onPress={() => mount && onRequestMount(mount)}
          isDisabled={!mountAllowed || mount == null}
        />
        <IconAction
          label={
            manageWorktreeAllowed
              ? "Crear nuevo worktree"
              : "Requiere capability manage_worktree"
          }
          icon={<GitBranchPlus size={14} />}
          onPress={() => mount && onCreateWorktree(mount)}
          isDisabled={!manageWorktreeAllowed || mount == null}
        />
        <IconAction
          label={
            hasStoredToken
              ? "Renovar lease"
              : "Renovar requiere un lease_token de esta sesión"
          }
          icon={<RotateCw size={14} />}
          onPress={() => renewMutation.mutate()}
          isDisabled={!hasStoredToken}
          isLoading={renewMutation.isPending}
        />
        <IconAction
          label={
            hasStoredToken
              ? "Liberar lease"
              : "Liberar requiere un lease_token de esta sesión"
          }
          icon={<LogOut size={14} />}
          onPress={() => releaseMutation.mutate()}
          isDisabled={!hasStoredToken}
          isLoading={releaseMutation.isPending}
          color="danger"
        />
        {onClose && (
          <IconAction
            label="Cerrar detalle"
            icon={<X size={16} />}
            onPress={onClose}
            className="ml-auto"
          />
        )}
      </div>
      {actionError != null && (
        <ApiErrorMessage error={actionError} />
      )}
    </div>
  );
}

interface IconActionProps {
  label: string;
  icon: React.ReactNode;
  onPress?: () => void;
  isDisabled?: boolean;
  isLoading?: boolean;
  color?: "primary" | "danger" | "default";
  className?: string;
}

function IconAction({
  label, icon, onPress, isDisabled, isLoading, color, className,
}: IconActionProps) {
  return (
    <AppTooltip variant="action" title={label}>
      <Button
        size="sm"
        isIconOnly
        variant="light"
        color={color}
        aria-label={label}
        isDisabled={isDisabled}
        isLoading={isLoading}
        onPress={onPress}
        className={className}
      >
        {icon}
      </Button>
    </AppTooltip>
  );
}
