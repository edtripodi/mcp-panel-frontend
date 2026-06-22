import { Button } from "@heroui/button";
import { DatePicker } from "@heroui/date-picker";
import { Textarea } from "@heroui/input";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type DateValue, getLocalTimeZone } from "@internationalized/date";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { Note, PlanPriority } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { SelectAssignee } from "../../../components/SelectAssignee";
import { SelectPrioridad } from "../../../components/SelectPrioridad";

type RemindValue = DateValue | null;

interface FormState {
  body_md: string;
  priority: PlanPriority | "";
  remind_at: RemindValue;
  /** Si vacío, self-note. Otro email requiere ASSIGN_TO_OTHERS. */
  target_dev_email: string;
}

const INITIAL_FORM: FormState = {
  body_md: "",
  priority: "",
  remind_at: null,
  target_dev_email: "",
};

function remindToIso(v: RemindValue): string | null {
  if (!v) return null;
  return v.toDate(getLocalTimeZone()).toISOString();
}

export interface NoteCreateFormProps {
  onSuccess: (created: Note) => void;
  onCancel: () => void;
}

export function NoteCreateForm({ onSuccess, onCancel }: NoteCreateFormProps) {
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const setField = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((prev) => ({ ...prev, [k]: v }));
  const qc = useQueryClient();

  const create = useMutation({
    mutationFn: async (s: FormState) => {
      const body: Record<string, unknown> = { body_md: s.body_md };
      if (s.priority) body.priority = s.priority;
      const remindIso = remindToIso(s.remind_at);
      if (remindIso) body.remind_at = remindIso;
      if (s.target_dev_email) body.target_dev_email = s.target_dev_email;
      return (await mcp.post<Note>("/api/management/notes", body)).data;
    },
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ["getListarNotes"] });
      onSuccess(created);
    },
  });

  const canSubmit = form.body_md.trim().length > 0 && !create.isPending;

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Crear nota
        </h2>
        <p className="text-xs text-default-500 mt-1">
          Recordatorio personal. Una vez creada, sólo se puede archivar o borrar
          (no se edita).
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <Textarea
          size="sm"
          variant="bordered"
          label="Contenido (markdown)"
          isRequired
          minRows={5}
          value={form.body_md}
          onValueChange={(v) => setField("body_md", v)}
          description="Qué querés recordar. Soporta markdown (GFM)."
        />

        <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6">
          <div className="col-span-4 md:col-span-4 xl:col-span-6">
            <SelectPrioridad
              value={form.priority}
              onChange={(p) => setField("priority", p as PlanPriority | "")}
              includeNone
              noneLabel="Sin prioridad"
              description="Opcional. Determina el orden del feed."
            />
          </div>
          <div className="col-span-4 md:col-span-4 xl:col-span-6">
            <DatePicker
              size="sm"
              variant="bordered"
              label="Recordatorio"
              granularity="minute"
              hourCycle={24}
              value={form.remind_at}
              onChange={(v) => setField("remind_at", v)}
              description="Opcional. Hora local (Argentina); se guarda en UTC. Marca la nota como overdue al pasar."
            />
          </div>
        </div>

        <SelectAssignee
          value={form.target_dev_email}
          onChange={(email) => setField("target_dev_email", email)}
          label="Target dev"
          placeholder="Vacío = self-note (para vos mismo)"
          description="Si lo dejás vacío, la nota es para vos. Apuntar a otro dev requiere capability assign_to_others."
        />

        {create.isError && <ApiErrorMessage error={create.error} />}
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onCancel}>Cancelar</Button>
        <Button
          size="sm"
          color="primary"
          isDisabled={!canSubmit}
          isLoading={create.isPending}
          onPress={() => create.mutate(form)}
        >
          Crear nota
        </Button>
      </footer>
    </div>
  );
}
