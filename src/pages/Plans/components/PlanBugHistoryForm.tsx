import { Button } from "@heroui/button";
import { useMemo } from "react";
import type { PlanFull } from "../../../api/types";
import { ClaudeCodeCommandPreview } from "../../../components/ClaudeCodeCommandPreview";
import { formatToolCall } from "../../../lib/formatToolCall";

export interface PlanBugHistoryFormProps {
  plan: PlanFull;
  onClose: () => void;
}

export function PlanBugHistoryForm({ plan, onClose }: PlanBugHistoryFormProps) {
  const command = useMemo(
    () =>
      formatToolCall("ticket_op", {
        operation: "bug_history",
        params: { plan_id: plan.id },
      }),
    [plan.id],
  );

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Historial del bug #{plan.id}
        </h2>
        <p className="text-xs text-default-500 mt-1">{plan.title}</p>
        <p className="text-xs text-default-500 mt-2">
          <code>ticket_op bug_history</code> devuelve el timeline enriquecido
          del bug: derivaciones, reaperturas, corridas del auto-fixer,
          answered/fixed, y cualquier reclassify. Complementa la tab{" "}
          <em>Eventos</em> del detail (que muestra el audit log crudo) con
          una vista narrativa pensada para bugs específicamente.
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <ClaudeCodeCommandPreview
          command={command}
          helpText="Pegá esto en Claude Code para ver el timeline del bug (respuesta read-only)."
        />
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>Cerrar</Button>
      </footer>
    </div>
  );
}
