import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Archive, Trash2 } from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { Note } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../components/ChartTooltipCard";

export interface NoteActionsProps {
  note: Note;
  /** Callback cuando una acción destructiva tiene éxito (archive/delete);
   *  el padre cierra el modal. */
  onAfterAction: () => void;
}

export function NoteActions({ note, onAfterAction }: NoteActionsProps) {
  const qc = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const canArchive = note.status === "open";

  const archive = useMutation({
    mutationFn: async () => (
      await mcp.patch(`/api/management/notes/${note.id}`, {
        status: "archived",
      })
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarNotes"] });
      onAfterAction();
    },
  });

  const remove = useMutation({
    mutationFn: async () => (
      await mcp.delete(`/api/management/notes/${note.id}`)
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarNotes"] });
      onAfterAction();
    },
  });

  const error = archive.error ?? remove.error;

  return (
    <div className="flex flex-wrap items-center gap-2 mr-auto">
      {canArchive && (
        <AppTooltip variant="action" title="Archiva la nota (PATCH /notes/{id} con {status: 'archived'}). Archive es one-way.">
          <Button
            size="sm"
            variant="flat"
            color="warning"
            startContent={<Archive size={14} />}
            isLoading={archive.isPending}
            onPress={() => archive.mutate()}
          >
            Archivar
          </Button>
        </AppTooltip>
      )}

      {!confirmDelete ? (
        <AppTooltip variant="action" title="Hard delete (DELETE /notes/{id}). No se puede recuperar.">
          <Button
            size="sm"
            variant="flat"
            color="danger"
            startContent={<Trash2 size={14} />}
            onPress={() => setConfirmDelete(true)}
          >
            Borrar
          </Button>
        </AppTooltip>
      ) : (
        <div className="flex items-center gap-2">
          <span className="text-xs text-danger">¿Confirmás borrar?</span>
          <Button
            size="sm"
            variant="flat"
            color="default"
            onPress={() => setConfirmDelete(false)}
          >
            Cancelar
          </Button>
          <Button
            size="sm"
            color="danger"
            isLoading={remove.isPending}
            onPress={() => remove.mutate()}
          >
            Sí, borrar
          </Button>
        </div>
      )}

      {error && (
        <Chip size="sm" color="danger" variant="flat">
          <ApiErrorMessage error={error} variant="inline" />
        </Chip>
      )}
    </div>
  );
}
