import { Button } from "@heroui/button";
import { Textarea } from "@heroui/input";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { IdeaDiscardPayload } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";

export interface IdeaDiscardModalProps {
  ideaId: number;
  onClose: () => void;
}

/** Modal `size="md"` para descartar una idea. `reason` es required por el
 *  server (400 `reason_required`); el FE también lo enforcea antes del POST.
 *  Botón confirmar en color `danger` — la acción no se puede revertir desde
 *  la UI (una idea `discarded` no puede re-descartarse). */
export function IdeaDiscardModal({
  ideaId, onClose,
}: IdeaDiscardModalProps) {
  const [reason, setReason] = useState("");
  const qc = useQueryClient();

  const discard = useMutation({
    mutationFn: async () => {
      const body: IdeaDiscardPayload = { reason: reason.trim() };
      return (
        await mcp.post(`/api/management/ideas/${ideaId}/discard`, body)
      ).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarIdeas"] });
      qc.invalidateQueries({ queryKey: ["getIdeaDetalle", ideaId] });
      qc.invalidateQueries({ queryKey: ["getIdeasCountByStatus"] });
      onClose();
    },
  });

  const canSubmit = reason.trim().length > 0 && !discard.isPending;

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Descartar idea #{ideaId}
        </h2>
        <p className="text-xs text-default-500 mt-1">
          La idea pasa a estado <code>discarded</code> con este motivo en el
          log de eventos. Una idea descartada no puede re-descartarse (400{" "}
          <code>idea_not_open</code>).
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-3">
        <Textarea
          size="sm"
          variant="bordered"
          label="Motivo"
          isRequired
          minRows={3}
          value={reason}
          onValueChange={setReason}
          placeholder="ej. no prioritario para este trimestre; overlapping con la idea #58"
          description="Requerido por el server. Va al IdeaEvent de descarte."
        />

        {discard.isError && <ApiErrorMessage error={discard.error} />}
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>Cancelar</Button>
        <Button
          size="sm"
          color="danger"
          startContent={<Trash2 size={16} />}
          isDisabled={!canSubmit}
          isLoading={discard.isPending}
          onPress={() => discard.mutate()}
        >
          Descartar idea
        </Button>
      </footer>
    </div>
  );
}
