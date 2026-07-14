import { Button } from "@heroui/button";
import { useMemo } from "react";
import type { PlanFull } from "../../../api/types";
import { ClaudeCodeCommandPreview } from "../../../components/ClaudeCodeCommandPreview";
import { formatToolCall } from "../../../lib/formatToolCall";

export interface PlanStartWorkFormProps {
  plan: PlanFull;
  onClose: () => void;
}

export function PlanStartWorkForm({ plan, onClose }: PlanStartWorkFormProps) {
  const command = useMemo(
    () => formatToolCall("start_work", { plan_id: plan.id }),
    [plan.id],
  );

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Empezar a trabajar en #{plan.id}
        </h2>
        <p className="text-xs text-default-500 mt-1">{plan.title}</p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <p className="text-sm text-default-700">
          Marca que arrancaste a trabajar el plan (necesario para la métrica
          de work-time). Es idempotente: si ya lo emitiste antes, el backend
          no dispara un segundo evento.
        </p>

        <ClaudeCodeCommandPreview
          command={command}
          helpText="Pegá esto en Claude Code para emitir el evento started_work."
        />
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>Cerrar</Button>
      </footer>
    </div>
  );
}
