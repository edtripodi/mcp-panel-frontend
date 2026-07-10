import { Button } from "@heroui/button";
import { Textarea } from "@heroui/input";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { RotateCw } from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../../api/managementClient";
import type {
  FeatureJob, PostFeatureRequeueResponse,
} from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";

export interface FeatureRequeueFormProps {
  job: FeatureJob;
  onSuccess: () => void;
  onCancel: () => void;
}

/** Reintenta un feature trabado (`need_human`/`failed`) desde `origin/main`
 *  fresco (`POST /feature_jobs/{id}/requeue`) — descarta el intento anterior.
 *  Gate real (nota 387): staff backend del slug o admin. */
export function FeatureRequeueForm({ job, onSuccess, onCancel }: FeatureRequeueFormProps) {
  const [reason, setReason] = useState("");
  const qc = useQueryClient();

  const requeue = useMutation({
    mutationFn: async () => {
      const body: Record<string, unknown> = {};
      const trimmed = reason.trim();
      if (trimmed) body.reason = trimmed;
      return (
        await mcp.post<PostFeatureRequeueResponse>(
          `/api/management/feature_jobs/${job.id}/requeue`,
          body,
        )
      ).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarFeatureJobs"] });
      qc.invalidateQueries({ queryKey: ["getFeatureJob", job.id] });
      qc.invalidateQueries({ queryKey: ["getListarPlanEvents"] });
      qc.invalidateQueries({ queryKey: ["getFeatureFlow", job.plan_id] });
      onSuccess();
    },
  });

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Reintentar feature
        </h2>
        <p className="text-xs text-default-500 mt-1">
          Feature · job #{job.id} · plan #{job.plan_id}
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <div className="bg-warning-50 border border-warning-200 rounded-md p-3 space-y-1">
          <p className="text-xs font-semibold text-warning-700 uppercase">
            Parte de origin/main fresco
          </p>
          <p className="text-xs text-warning-700">
            Descarta el intento anterior (branch{" "}
            <code>{job.branch ?? "del feature"}</code>) y re-dispara el executor
            desde un HEAD limpio de <code>origin/main</code>. Usalo después de
            resolver la causa del bloqueo (ej. la dependencia ya está en main).
          </p>
        </div>

        <Textarea
          size="sm"
          variant="bordered"
          label="Motivo (opcional)"
          placeholder="Ej: 'origin/main ya tiene el fix de la dependencia; reintentar desde base limpia.'"
          minRows={3}
          value={reason}
          onValueChange={setReason}
          description="Queda en el audit log del pipeline."
        />

        {requeue.isError && <ApiErrorMessage error={requeue.error} />}
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button
          size="sm"
          variant="light"
          onPress={onCancel}
          isDisabled={requeue.isPending}
        >
          Cancelar
        </Button>
        <Button
          size="sm"
          color="warning"
          startContent={<RotateCw size={14} />}
          isLoading={requeue.isPending}
          onPress={() => requeue.mutate()}
        >
          Reintentar
        </Button>
      </footer>
    </div>
  );
}
