import { Button } from "@heroui/button";
import { Input, Textarea } from "@heroui/input";
import { Select, SelectItem } from "@heroui/select";
import { Spinner } from "@heroui/spinner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { PLAN_PRIORITY_LABELS } from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import {
  PLAN_PRIORITY_VALUES,
  type IdeaFull,
  type IdeaUpdatePayload,
  type PlanPriority,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import type { IdeaModalView } from "../types/modalView";

const NO_PRIORITY_KEY = "__none__";

/** Todos los campos de texto de la tabla `idea` son VARCHAR(255) en el BE.
 *  Sin este cap, un `what` largo tiraba 500 al PATCH y la edición se perdía. */
const VARCHAR_LIMIT = 255;

function charCounterColor(len: number, max: number): string {
  const pct = (len / max) * 100;
  if (pct >= 90) return "text-danger";
  if (pct >= 60) return "text-warning";
  return "text-success";
}

function CharCounter({ len, max = VARCHAR_LIMIT }: { len: number; max?: number }) {
  return (
    <span className={`text-[10px] tabular-nums ${charCounterColor(len, max)}`}>
      {len}/{max}
    </span>
  );
}

interface EditableFields {
  title: string;
  what: string;
  who_and_goal: string;
  pain_today: string;
  example: string;
  commercial_urgency: string;
  screen_hint: string;
  client_ref: string;
  demand: string;
  priority: PlanPriority | null;
}

function fromIdea(idea: IdeaFull): EditableFields {
  return {
    title: idea.title,
    what: idea.what ?? "",
    who_and_goal: idea.who_and_goal ?? "",
    pain_today: idea.pain_today ?? "",
    example: idea.example ?? "",
    commercial_urgency: idea.commercial_urgency ?? "",
    screen_hint: idea.screen_hint ?? "",
    client_ref: idea.client_ref ?? "",
    demand: idea.demand ?? "",
    priority: idea.priority,
  };
}

/** Payload diff-only: solo lo que cambió. Evita disparar IdeaEvent con diffs
 *  triviales y aprovecha que el PATCH acepta patch parcial. `priority` no
 *  puede desetearse a null vía este endpoint — el server no lo permite; si
 *  el usuario elige "sin prioridad" y la idea ya tenía una, no lo enviamos
 *  (queda igual). Idem si la elige y la idea ya tenía la misma. */
function buildPatch(current: EditableFields, original: EditableFields): IdeaUpdatePayload {
  const patch: IdeaUpdatePayload = {};
  if (current.title.trim() !== original.title) patch.title = current.title.trim();
  if (current.what.trim() !== (original.what ?? "")) patch.what = current.what.trim();
  if (current.who_and_goal.trim() !== (original.who_and_goal ?? "")) {
    patch.who_and_goal = current.who_and_goal.trim();
  }
  if (current.pain_today.trim() !== (original.pain_today ?? "")) {
    patch.pain_today = current.pain_today.trim();
  }
  if (current.example.trim() !== (original.example ?? "")) {
    patch.example = current.example.trim();
  }
  if (current.commercial_urgency.trim() !== (original.commercial_urgency ?? "")) {
    patch.commercial_urgency = current.commercial_urgency.trim();
  }
  if (current.screen_hint.trim() !== (original.screen_hint ?? "")) {
    patch.screen_hint = current.screen_hint.trim();
  }
  if (current.client_ref.trim() !== (original.client_ref ?? "")) {
    patch.client_ref = current.client_ref.trim();
  }
  if (current.demand.trim() !== (original.demand ?? "")) {
    patch.demand = current.demand.trim();
  }
  if (current.priority && current.priority !== original.priority) {
    patch.priority = current.priority;
  }
  return patch;
}

export interface IdeaEditModalProps {
  ideaId: number;
  onClose: () => void;
  onSwitchView: (next: IdeaModalView) => void;
}

/** Modal de edición de una idea. Aditivo al triage: solo activa cuando la idea
 *  está en `raw`/`triaging`. No permite tocar `fe_project_slug` ni `status`
 *  (esos cambian por promote/discard/mark_duplicate). Ver FR MCP #2152. */
export function IdeaEditModal({ ideaId, onClose, onSwitchView }: IdeaEditModalProps) {
  const qc = useQueryClient();

  const ideaQuery = useQuery({
    queryKey: ["getIdeaDetalle", ideaId],
    queryFn: async () => (
      await mcp.get<IdeaFull>(`/api/management/ideas/${ideaId}`)
    ).data,
  });

  const original = useMemo(
    () => (ideaQuery.data ? fromIdea(ideaQuery.data) : null),
    [ideaQuery.data],
  );

  const [draft, setDraft] = useState<EditableFields | null>(null);
  const fields = draft ?? original;

  const patch = fields && original ? buildPatch(fields, original) : null;
  const hasChanges = patch != null && Object.keys(patch).length > 0;

  const validationError = (() => {
    if (!fields) return null;
    if (!fields.title.trim()) return "El título no puede quedar vacío.";
    if (!fields.what.trim()) return "El detalle (what) no puede quedar vacío.";
    if (!fields.who_and_goal.trim()) return "Quién/objetivo no puede quedar vacío.";
    if (!fields.client_ref.trim() && !fields.demand.trim()) {
      return "Al menos uno de Referencia cliente o Demanda debe estar completo.";
    }
    return null;
  })();

  const update = useMutation({
    mutationFn: async () => {
      if (!patch) throw new Error("no_changes");
      return (
        await mcp.patch<IdeaFull>(`/api/management/ideas/${ideaId}`, patch)
      ).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarIdeas"] });
      qc.invalidateQueries({ queryKey: ["getIdeaDetalle", ideaId] });
      qc.invalidateQueries({ queryKey: ["getIdeasCountByStatus"] });
      onSwitchView({ kind: "detail", ideaId });
    },
  });

  const canSubmit =
    fields != null && hasChanges && validationError == null && !update.isPending;

  const patchField = <K extends keyof EditableFields>(
    key: K,
    value: EditableFields[K],
  ) => {
    setDraft((prev) => ({ ...(prev ?? original)!, [key]: value }));
  };

  if (ideaQuery.isLoading || !fields) {
    return (
      <div className="p-6">
        <Spinner size="sm" label="Cargando idea…" />
      </div>
    );
  }
  if (ideaQuery.error) {
    return (
      <div className="p-6">
        <ApiErrorMessage error={ideaQuery.error} />
      </div>
    );
  }

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Editar idea #{ideaId}
        </h2>
        <p className="text-xs text-default-500 mt-1">
          Ajustá prioridad y textos del intake. Cambios de estado se hacen desde
          Promover / Descartar / Marcar duplicada.
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3">
          <Input
            size="sm"
            variant="bordered"
            label="Título"
            isRequired
            maxLength={VARCHAR_LIMIT}
            value={fields.title}
            onValueChange={(v) => patchField("title", v)}
            isInvalid={!fields.title.trim()}
            description={
              <span className="flex justify-end">
                <CharCounter len={fields.title.length} />
              </span>
            }
          />
          <Select
            size="sm"
            variant="bordered"
            label="Prioridad"
            className="md:w-48"
            selectedKeys={new Set([fields.priority ?? NO_PRIORITY_KEY])}
            onSelectionChange={(keys) => {
              const k = Array.from(keys)[0] as string | undefined;
              patchField(
                "priority",
                k && k !== NO_PRIORITY_KEY ? (k as PlanPriority) : null,
              );
            }}
          >
            <SelectItem key={NO_PRIORITY_KEY}>Sin prioridad</SelectItem>
            <>
              {PLAN_PRIORITY_VALUES.map((p) => (
                <SelectItem key={p}>{PLAN_PRIORITY_LABELS[p]}</SelectItem>
              ))}
            </>
          </Select>
        </div>

        <Textarea
          size="sm"
          variant="bordered"
          label="Detalle (what)"
          isRequired
          minRows={2}
          maxLength={VARCHAR_LIMIT}
          value={fields.what}
          onValueChange={(v) => patchField("what", v)}
          isInvalid={!fields.what.trim()}
          description={
            <span className="flex justify-end">
              <CharCounter len={fields.what.length} />
            </span>
          }
        />

        <Textarea
          size="sm"
          variant="bordered"
          label="Quién / objetivo"
          isRequired
          minRows={2}
          maxLength={VARCHAR_LIMIT}
          value={fields.who_and_goal}
          onValueChange={(v) => patchField("who_and_goal", v)}
          isInvalid={!fields.who_and_goal.trim()}
          description={
            <span className="flex justify-end">
              <CharCounter len={fields.who_and_goal.length} />
            </span>
          }
        />

        <Textarea
          size="sm"
          variant="bordered"
          label="Problema actual (pain_today)"
          minRows={2}
          maxLength={VARCHAR_LIMIT}
          value={fields.pain_today}
          onValueChange={(v) => patchField("pain_today", v)}
          description={
            <span className="flex justify-end">
              <CharCounter len={fields.pain_today.length} />
            </span>
          }
        />

        <Textarea
          size="sm"
          variant="bordered"
          label="Caso de uso concreto (example)"
          minRows={2}
          maxLength={VARCHAR_LIMIT}
          value={fields.example}
          onValueChange={(v) => patchField("example", v)}
          description={
            <span className="flex justify-end">
              <CharCounter len={fields.example.length} />
            </span>
          }
        />

        <Textarea
          size="sm"
          variant="bordered"
          label="Urgencia comercial"
          minRows={2}
          maxLength={VARCHAR_LIMIT}
          value={fields.commercial_urgency}
          onValueChange={(v) => patchField("commercial_urgency", v)}
          description={
            <span className="flex justify-end">
              <CharCounter len={fields.commercial_urgency.length} />
            </span>
          }
        />

        <Input
          size="sm"
          variant="bordered"
          label="Pantalla / vista involucrada"
          maxLength={VARCHAR_LIMIT}
          value={fields.screen_hint}
          onValueChange={(v) => patchField("screen_hint", v)}
          description={
            <span className="flex justify-end">
              <CharCounter len={fields.screen_hint.length} />
            </span>
          }
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Input
            size="sm"
            variant="bordered"
            label="Referencia cliente"
            maxLength={VARCHAR_LIMIT}
            value={fields.client_ref}
            onValueChange={(v) => patchField("client_ref", v)}
            description={
              <span className="flex justify-between gap-2">
                <span>Cliente que pidió esta idea. Al menos uno de client_ref o demanda debe estar.</span>
                <CharCounter len={fields.client_ref.length} />
              </span>
            }
          />
          <Input
            size="sm"
            variant="bordered"
            label="Demanda"
            maxLength={VARCHAR_LIMIT}
            value={fields.demand}
            onValueChange={(v) => patchField("demand", v)}
            description={
              <span className="flex justify-between gap-2">
                <span>Origen genérico (interno/ops/etc).</span>
                <CharCounter len={fields.demand.length} />
              </span>
            }
          />
        </div>

        {validationError && (
          <p className="text-xs text-danger">{validationError}</p>
        )}
        {update.isError && <ApiErrorMessage error={update.error} />}
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>Cancelar</Button>
        <Button
          size="sm"
          color="primary"
          isDisabled={!canSubmit}
          isLoading={update.isPending}
          onPress={() => update.mutate()}
        >
          Guardar cambios
        </Button>
      </footer>
    </div>
  );
}
