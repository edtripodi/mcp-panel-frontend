import { Button } from "@heroui/button";
import { Spinner } from "@heroui/spinner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Hand, LogOut } from "lucide-react";
import { useEffect, useState } from "react";
import {
  getOpsJob,
  postBranchOp,
} from "../../../../../api/managementClient";
import type {
  BranchOpBody,
  BranchOpKind,
  OpsJob,
} from "../../../../../api/types";
import { ApiErrorMessage } from "../../../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";
import type { LeaseLayerState } from "../../../types/beLayeredModel";

export interface LeaseOpsActionsProps {
  lease: LeaseLayerState;
  serviceSlug: string;
  canManageGrants: boolean;
  /** Callback al terminar (success o failed) un ops_job. Típicamente
   *  `qc.invalidateQueries(["getMountState", slug])` del padre para forzar
   *  refresh del mount state. */
  onOpsCompleted?: () => void;
}

/** Botones "Release lease" / "Steal lease" + polling `ops_job` hasta done|failed.
 *  Extraído del ex-`LeaseLayerBar` para poder reusarse desde el ribbon de
 *  lease del `WorktreeLayerCard` (#2359 rediseño — Lease dejó de ser una col
 *  y pasó a ser un indicador embebido en la card del worktree apuntado).
 *
 *  Wire idéntico al legacy: `postBranchOp(slug, {kind})` → devuelve `job_id`
 *  → `getOpsJob(job_id)` cada 1s vía `refetchInterval` funcional → al terminar
 *  invalidate del mount y disparo del callback. */
export function LeaseOpsActions({
  lease,
  serviceSlug,
  canManageGrants,
  onOpsCompleted,
}: LeaseOpsActionsProps) {
  const qc = useQueryClient();
  const [activeJobId, setActiveJobId] = useState<number | null>(null);
  const [lastKind, setLastKind] = useState<BranchOpKind | null>(null);

  const mutation = useMutation({
    mutationFn: (kind: BranchOpKind) => {
      const body: BranchOpBody = { kind };
      return postBranchOp(serviceSlug, body);
    },
    onSuccess: (data, kind) => {
      setActiveJobId(data.job_id);
      setLastKind(kind);
    },
  });

  const opsJobQuery = useQuery<OpsJob | null>({
    queryKey: ["opsJob", activeJobId],
    queryFn: async () => {
      if (activeJobId == null) return null;
      return await getOpsJob(activeJobId);
    },
    enabled: activeJobId != null,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status === "done" || status === "failed") return false;
      return 1000;
    },
    staleTime: 0,
    gcTime: 30_000,
  });

  const jobStatus = opsJobQuery.data?.status ?? null;
  const isRunning =
    mutation.isPending ||
    (activeJobId != null && jobStatus !== "done" && jobStatus !== "failed");

  useEffect(() => {
    if (jobStatus === "done" || jobStatus === "failed") {
      qc.invalidateQueries({ queryKey: ["getMountState", serviceSlug] });
      onOpsCompleted?.();
    }
  }, [jobStatus, qc, serviceSlug, onOpsCompleted]);

  const canRelease = lease.held && lease.heldByMe;
  const canSteal = lease.held && !lease.heldByMe && canManageGrants;

  if (!canRelease && !canSteal) return null;

  return (
    <div className="inline-flex items-center gap-1">
      {isRunning && (
        <span className="inline-flex items-center gap-1 text-[11px] text-default-500">
          <Spinner size="sm" />
          <span>{lastKind === "release_lease" ? "Liberando…" : "Robando…"}</span>
        </span>
      )}
      {jobStatus === "failed" && opsJobQuery.data?.error && (
        <span className="text-[11px] text-danger-700">
          {opsJobQuery.data.error}
        </span>
      )}
      {mutation.error && (
        <span className="text-[11px]">
          <ApiErrorMessage error={mutation.error} />
        </span>
      )}
      {canRelease && (
        <AppTooltip
          variant="dense"
          title="Liberar lease"
          footer="Devuelve el sandbox a canonical (o al próximo en cola)"
          placement="top"
        >
          <span className="inline-flex">
            <Button
              size="sm"
              variant="light"
              color="warning"
              isIconOnly
              isDisabled={isRunning}
              aria-label="Liberar lease"
              onPress={() => mutation.mutate("release_lease")}
            >
              <LogOut size={14} />
            </Button>
          </span>
        </AppTooltip>
      )}
      {canSteal && (
        <AppTooltip
          variant="dense"
          title="Robar lease"
          footer={`Preempta al holder actual (requiere manage_grants global)`}
          placement="top"
        >
          <span className="inline-flex">
            <Button
              size="sm"
              variant="light"
              color="danger"
              isIconOnly
              isDisabled={isRunning}
              aria-label="Robar lease"
              onPress={() => mutation.mutate("steal_lease")}
            >
              <Hand size={14} />
            </Button>
          </span>
        </AppTooltip>
      )}
    </div>
  );
}
