import { Button } from "@heroui/button";
import { useMemo, useState } from "react";
import { PLAN_PRIORITY_LABELS } from "../../../api/labels";
import type { PlanFull, PlanPriority } from "../../../api/types";
import { ClaudeCodeCommandPreview } from "../../../components/ClaudeCodeCommandPreview";
import { SelectPrioridad } from "../../../components/SelectPrioridad";
import { formatToolCall } from "../../../lib/formatToolCall";

export interface PlanSetPriorityFormProps {
  plan: PlanFull;
  onClose: () => void;
}

export function PlanSetPriorityForm({ plan, onClose }: PlanSetPriorityFormProps) {
  const [priority, setPriority] = useState<PlanPriority>(plan.priority ?? "med");

  const command = useMemo(
    () =>
      formatToolCall("ticket_op", {
        operation: "set_priority",
        params: { plan_id: plan.id, priority },
      }),
    [plan.id, priority],
  );

  const isNoOp = priority === (plan.priority ?? "med") && plan.priority != null;
  const currentLabel = plan.priority
    ? PLAN_PRIORITY_LABELS[plan.priority]
    : "sin prioridad";

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Cambiar prioridad — plan #{plan.id}
        </h2>
        <p className="text-xs text-default-500 mt-1">{plan.title}</p>
        <p className="text-xs text-default-500 mt-2">
          Actual: <strong>{currentLabel}</strong>
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <SelectPrioridad
          value={priority}
          onChange={(v) => v && setPriority(v)}
          isRequired
          description="El comando genera ticket_op set_priority. Emite evento priority_changed."
        />

        {isNoOp && (
          <p className="text-xs text-default-500">
            El plan ya tiene esa prioridad. Cambiala para generar un comando útil.
          </p>
        )}

        <ClaudeCodeCommandPreview
          command={command}
          helpText="Pegá esto en Claude Code para cambiar la prioridad."
        />
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>Cerrar</Button>
      </footer>
    </div>
  );
}
