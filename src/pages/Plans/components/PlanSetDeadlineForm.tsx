import { Button } from "@heroui/button";
import { DatePicker } from "@heroui/date-picker";
import {
  type DateValue,
  getLocalTimeZone,
  parseAbsolute,
} from "@internationalized/date";
import { useMemo, useState } from "react";
import type { PlanFull } from "../../../api/types";
import { ClaudeCodeCommandPreview } from "../../../components/ClaudeCodeCommandPreview";
import { formatToolCall } from "../../../lib/formatToolCall";

export interface PlanSetDeadlineFormProps {
  plan: PlanFull;
  onClose: () => void;
}

function initialValue(plan: PlanFull): DateValue | null {
  if (!plan.deadline_at) return null;
  try {
    return parseAbsolute(plan.deadline_at, getLocalTimeZone());
  } catch {
    return null;
  }
}

export function PlanSetDeadlineForm({ plan, onClose }: PlanSetDeadlineFormProps) {
  const [value, setValue] = useState<DateValue | null>(() => initialValue(plan));

  const command = useMemo(() => {
    const iso = value?.toDate(getLocalTimeZone()).toISOString();
    return formatToolCall("ticket_op", {
      operation: "set_deadline",
      params: {
        plan_id: plan.id,
        deadline_at: iso ?? null,
      },
    });
  }, [plan.id, value]);

  const isMissing = value == null;

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Cambiar deadline — plan #{plan.id}
        </h2>
        <p className="text-xs text-default-500 mt-1">{plan.title}</p>
        <p className="text-xs text-default-500 mt-2">
          Actual:{" "}
          <strong>
            {plan.deadline_at
              ? new Date(plan.deadline_at).toLocaleString("es-AR")
              : "sin deadline"}
          </strong>
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <DatePicker
          size="sm"
          variant="bordered"
          label="Nuevo deadline"
          granularity="minute"
          hourCycle={24}
          value={value}
          onChange={setValue}
          description="Hora local (Argentina). Se serializa en UTC ISO-8601."
        />

        {isMissing && (
          <p className="text-xs text-default-500">
            Elegí una fecha para armar el comando. Pasando <code>null</code>{" "}
            el server borra el deadline actual.
          </p>
        )}

        <ClaudeCodeCommandPreview
          command={command}
          helpText="Pegá esto en Claude Code para cambiar el deadline. Emite evento deadline_changed."
        />
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>Cerrar</Button>
      </footer>
    </div>
  );
}
