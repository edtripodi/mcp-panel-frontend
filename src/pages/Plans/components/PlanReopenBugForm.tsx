import { Button } from "@heroui/button";
import { Textarea } from "@heroui/input";
import { useMemo, useState } from "react";
import type { PlanFull } from "../../../api/types";
import { ClaudeCodeCommandPreview } from "../../../components/ClaudeCodeCommandPreview";
import { formatToolCall } from "../../../lib/formatToolCall";

export interface PlanReopenBugFormProps {
  plan: PlanFull;
  onClose: () => void;
}

export function PlanReopenBugForm({ plan, onClose }: PlanReopenBugFormProps) {
  const [reason, setReason] = useState("");

  const command = useMemo(
    () =>
      formatToolCall("ticket_op", {
        operation: "reopen_bug",
        params: { plan_id: plan.id, reason },
      }),
    [plan.id, reason],
  );

  const isMissing = reason.trim() === "";

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Reabrir bug #{plan.id}
        </h2>
        <p className="text-xs text-default-500 mt-1">{plan.title}</p>
        <p className="text-xs text-default-500 mt-2">
          Reabre un bug ya cerrado. Vuelve a status <code>open</code> y emite
          un evento <code>reopened</code> con el motivo.
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <Textarea
          size="sm"
          variant="bordered"
          label="Motivo de la reapertura"
          isRequired
          minRows={4}
          value={reason}
          onValueChange={setReason}
          description="Qué sigue fallando o qué se detectó tras el cierre. El team dueño lo necesita para retomar sin re-triagearlo."
        />

        {isMissing && (
          <p className="text-xs text-default-500">
            El motivo es requerido para armar el comando.
          </p>
        )}

        <ClaudeCodeCommandPreview
          command={command}
          helpText="Pegá esto en Claude Code para reabrir el bug."
        />
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>Cerrar</Button>
      </footer>
    </div>
  );
}
