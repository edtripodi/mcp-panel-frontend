import { Button } from "@heroui/button";
import { Textarea } from "@heroui/input";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Ban, Check } from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { SprintLite } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";

type Action = null | "close" | "cancel";

export interface SprintCloseSectionProps {
  sprint: SprintLite;
}

/** Acciones terminales del sprint: close (completado) o cancel
 *  (descartado). Ambas requieren un `closed_reason_md` para trazabilidad. */
export function SprintCloseSection({ sprint }: SprintCloseSectionProps) {
  const qc = useQueryClient();
  const [action, setAction] = useState<Action>(null);
  const [reason, setReason] = useState("");

  const isActive = sprint.status === "active";

  const closeMut = useMutation({
    mutationFn: async (closed_reason_md: string) => (
      await mcp.post<SprintLite>(
        `/api/management/sprints/${sprint.id}/close`,
        { closed_reason_md },
      )
    ).data,
    onSuccess: () => {
      invalidate();
      setAction(null);
      setReason("");
    },
  });

  const cancelMut = useMutation({
    mutationFn: async (closed_reason_md: string) => (
      await mcp.post<SprintLite>(
        `/api/management/sprints/${sprint.id}/cancel`,
        { closed_reason_md },
      )
    ).data,
    onSuccess: () => {
      invalidate();
      setAction(null);
      setReason("");
    },
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["getSprint", sprint.id] });
    qc.invalidateQueries({ queryKey: ["getListarSprints"] });
    qc.invalidateQueries({ queryKey: ["getListarMisSprints"] });
    qc.invalidateQueries({ queryKey: ["getSprintEvents", sprint.id] });
  };

  if (!isActive) {
    return (
      <p className="text-xs text-default-500">
        Este sprint ya está {sprint.status}
        {sprint.closed_at
          ? ` desde ${new Date(sprint.closed_at).toLocaleString("es-AR")}` : ""}.
      </p>
    );
  }

  const handleSubmit = () => {
    if (action === null) return;
    const md = reason.trim();
    if (md.length === 0) return;
    if (action === "close") closeMut.mutate(md);
    else cancelMut.mutate(md);
  };

  const pending = closeMut.isPending || cancelMut.isPending;
  const submitError = closeMut.error ?? cancelMut.error;

  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold text-default-500 uppercase">
        Cerrar / cancelar
      </p>
      <p className="text-xs text-default-500">
        Una vez cerrado o cancelado, el sprint queda inmutable. Plans linkeados
        siguen apuntando al sprint terminado para trazabilidad histórica.
      </p>

      {action === null && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            color="success"
            variant="flat"
            startContent={<Check size={14} />}
            onPress={() => setAction("close")}
          >
            Cerrar sprint
          </Button>
          <Button
            size="sm"
            color="warning"
            variant="flat"
            startContent={<Ban size={14} />}
            onPress={() => setAction("cancel")}
          >
            Cancelar sprint
          </Button>
        </div>
      )}

      {action !== null && (
        <div className="border border-default-200 rounded-md p-3 space-y-2">
          <p className="text-xs text-default-600">
            {action === "close"
              ? "Cerrar: el sprint se completó (total o parcialmente)."
              : "Cancelar: se descarta el sprint sin marcarlo como completado."}
          </p>
          <Textarea
            size="sm"
            variant="bordered"
            label="Motivo (markdown)"
            isRequired
            minRows={2}
            value={reason}
            onValueChange={setReason}
            description="Resumen breve. Queda visible para todo el team."
          />
          <div className="flex items-center justify-end gap-2">
            <Button
              size="sm"
              variant="light"
              onPress={() => { setAction(null); setReason(""); }}
            >
              Volver
            </Button>
            <Button
              size="sm"
              color={action === "close" ? "success" : "warning"}
              isDisabled={reason.trim() === ""}
              isLoading={pending}
              onPress={handleSubmit}
            >
              Confirmar
            </Button>
          </div>
          {submitError && <ApiErrorMessage error={submitError} />}
        </div>
      )}
    </div>
  );
}
