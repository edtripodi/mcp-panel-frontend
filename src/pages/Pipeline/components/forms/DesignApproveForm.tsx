import { Button } from "@heroui/button";
import { Textarea } from "@heroui/input";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Info, PenLine } from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../../api/managementClient";
import type { DesignJob, PostDesignApproveResponse } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";

export interface DesignApproveFormProps {
  job: DesignJob;
  onSuccess: () => void;
  onCancel: () => void;
}

/** Gate PM/staff-BE del diseño (`POST /design_jobs/{id}/approve`). Dos
 *  caminos mutuamente excluyentes según el comentario de ajuste:
 *  - **sin comentario** → aprueba el diseño `ready` y encola el executor.
 *  - **con comentario** → NO aprueba: re-encola al designer para que ajuste.
 *
 *  Gate real (nota 387): staff backend del slug o admin. El botón ya viene
 *  gateado desde el detalle; el server revalida igual. */
export function DesignApproveForm({ job, onSuccess, onCancel }: DesignApproveFormProps) {
  const [commentMd, setCommentMd] = useState("");
  const qc = useQueryClient();

  const submit = useMutation({
    mutationFn: async (withComment: boolean) => {
      const body: Record<string, unknown> = {};
      if (withComment) body.comment_md = commentMd.trim();
      return (
        await mcp.post<PostDesignApproveResponse>(
          `/api/management/design_jobs/${job.id}/approve`,
          body,
        )
      ).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarDesignJobs"] });
      qc.invalidateQueries({ queryKey: ["getDesignJob", job.id] });
      qc.invalidateQueries({ queryKey: ["getListarFeatureJobs"] });
      qc.invalidateQueries({ queryKey: ["getListarPlanEvents"] });
      qc.invalidateQueries({ queryKey: ["getFeatureFlow", job.plan_id] });
      onSuccess();
    },
  });

  const hasComment = commentMd.trim().length > 0;
  const busy = submit.isPending;

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Revisar / aprobar diseño
        </h2>
        <p className="text-xs text-default-500 mt-1">
          Diseño · job #{job.id} · plan #{job.plan_id}
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <div className="bg-default-100 border border-default-200 rounded-md p-3 flex gap-2">
          <Info size={16} className="text-default-500 shrink-0 mt-0.5" />
          <div className="text-xs text-default-600 space-y-1">
            <p>
              <strong>Aprobar</strong> (sin comentario) dispara el executor: el
              feature se implementa automáticamente.
            </p>
            <p>
              <strong>Enviar ajuste</strong> (con comentario) NO aprueba:
              devuelve el diseño al designer para que lo corrija antes.
            </p>
          </div>
        </div>

        <Textarea
          size="sm"
          variant="bordered"
          label="Comentario de ajuste (opcional)"
          placeholder="Ej: 'Antes de implementar, contemplá el backfill de flows huérfanos existentes.'"
          minRows={4}
          value={commentMd}
          onValueChange={setCommentMd}
          description="Si dejás texto acá, el diseño vuelve al designer en vez de aprobarse."
        />

        {submit.isError && <ApiErrorMessage error={submit.error} />}
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button
          size="sm"
          variant="light"
          onPress={onCancel}
          isDisabled={busy}
        >
          Cancelar
        </Button>
        <Button
          size="sm"
          color="warning"
          variant="flat"
          startContent={<PenLine size={14} />}
          isDisabled={!hasComment || busy}
          isLoading={busy && hasComment}
          onPress={() => submit.mutate(true)}
        >
          Enviar ajuste
        </Button>
        <Button
          size="sm"
          color="success"
          startContent={<CheckCircle2 size={14} />}
          isDisabled={hasComment || busy}
          isLoading={busy && !hasComment}
          onPress={() => submit.mutate(false)}
        >
          Aprobar y ejecutar
        </Button>
      </footer>
    </div>
  );
}
