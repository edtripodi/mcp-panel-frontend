import { Button } from "@heroui/button";
import { useMemo } from "react";
import type { PlanFull } from "../../../api/types";
import { ClaudeCodeCommandPreview } from "../../../components/ClaudeCodeCommandPreview";
import { formatToolCall } from "../../../lib/formatToolCall";

export interface PlanClaimForAutofixFormProps {
  plan: PlanFull;
  onClose: () => void;
}

export function PlanClaimForAutofixForm({
  plan, onClose,
}: PlanClaimForAutofixFormProps) {
  const command = useMemo(
    () =>
      formatToolCall("ticket_op", {
        operation: "claim_for_autofix",
        params: { plan_id: plan.id },
      }),
    [plan.id],
  );

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Enviar al auto-fixer — bug #{plan.id}
        </h2>
        <p className="text-xs text-default-500 mt-1">{plan.title}</p>
        <p className="text-xs text-default-500 mt-2">
          <code>ticket_op claim_for_autofix</code> hace que el bot se
          auto-asigne el bug y arranque la corrida. Es el override manual
          del flow automático (staff-only) — típicamente el triage ya lo
          rutea sin intervención.
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <ClaudeCodeCommandPreview
          command={command}
          helpText="Pegá esto en Claude Code para que el bot tome el bug."
        />
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>Cerrar</Button>
      </footer>
    </div>
  );
}
