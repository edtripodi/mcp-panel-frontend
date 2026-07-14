import { Button } from "@heroui/button";
import { Textarea } from "@heroui/input";
import { useMemo, useState } from "react";
import type { PlanFull } from "../../../api/types";
import { ClaudeCodeCommandPreview } from "../../../components/ClaudeCodeCommandPreview";
import { formatToolCall } from "../../../lib/formatToolCall";
import { SelectParentPlan } from "./SelectParentPlan";

export interface PlanMarkDuplicateFormProps {
  plan: PlanFull;
  onClose: () => void;
}

export function PlanMarkDuplicateForm({
  plan, onClose,
}: PlanMarkDuplicateFormProps) {
  const [duplicateOf, setDuplicateOf] = useState<number | null>(null);
  const [reason, setReason] = useState("");

  const command = useMemo(() => {
    const args: Record<string, unknown> = {
      plan_id: plan.id,
      duplicate_of_plan_id: duplicateOf ?? 0,
    };
    if (reason.trim()) args.reason = reason;
    return formatToolCall("mark_duplicate", args);
  }, [plan.id, duplicateOf, reason]);

  const isMissing = duplicateOf === null;
  const isSelf = duplicateOf === plan.id;

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Marcar duplicado — bug #{plan.id}
        </h2>
        <p className="text-xs text-default-500 mt-1">{plan.title}</p>
        <p className="text-xs text-default-500 mt-2">
          Marca este bug como duplicado de otro. Pasa a status{" "}
          <code>cancelled</code> y queda linkeado en la conversación del bug
          canónico.
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <SelectParentPlan
          value={duplicateOf}
          onChange={setDuplicateOf}
          label="Bug canónico (target del duplicado)"
          description="Buscá el bug del que este es duplicado. Podés buscar entre todos los bugs del catálogo (no solo los tuyos)."
          isRequired
          mineOnly={false}
          scopeType={plan.scope_type}
          scopeId={plan.scope_id}
        />

        <Textarea
          size="sm"
          variant="bordered"
          label="Motivo (opcional)"
          minRows={3}
          value={reason}
          onValueChange={setReason}
          description="Contexto para el team dueño del bug canónico."
        />

        {isSelf && (
          <p className="text-xs text-danger">
            No podés marcar un bug como duplicado de sí mismo.
          </p>
        )}
        {isMissing && (
          <p className="text-xs text-default-500">
            Elegí el bug canónico para armar el comando.
          </p>
        )}

        <ClaudeCodeCommandPreview
          command={command}
          helpText="Pegá esto en Claude Code para marcar el duplicado."
        />
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>Cerrar</Button>
      </footer>
    </div>
  );
}
