import { Button } from "@heroui/button";
import { Textarea } from "@heroui/input";
import { useMemo, useState } from "react";
import type { PlanFull } from "../../../api/types";
import { ClaudeCodeCommandPreview } from "../../../components/ClaudeCodeCommandPreview";
import { SelectAssignee } from "../../../components/SelectAssignee";
import { formatToolCall } from "../../../lib/formatToolCall";

export interface PlanDerivateBugFormProps {
  plan: PlanFull;
  onClose: () => void;
}

export function PlanDerivateBugForm({
  plan, onClose,
}: PlanDerivateBugFormProps) {
  const [additionalDevEmail, setAdditionalDevEmail] = useState("");
  const [reason, setReason] = useState("");

  const command = useMemo(() => {
    const args: Record<string, unknown> = {
      plan_id: plan.id,
      additional_dev_email: additionalDevEmail,
    };
    if (reason.trim()) args.reason = reason;
    return formatToolCall("ticket_op", {
      operation: "derivate_bug",
      params: args,
    });
  }, [plan.id, additionalDevEmail, reason]);

  const isMissing = additionalDevEmail.trim() === "";
  const isSelfAssign =
    plan.assignee?.email != null &&
    plan.assignee.email === additionalDevEmail.trim();

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Derivar bug #{plan.id}
        </h2>
        <p className="text-xs text-default-500 mt-1">{plan.title}</p>
        <p className="text-xs text-default-500 mt-2">
          Suma un dev adicional al bug (sin sacar al asignado actual). El
          nuevo dev queda listado como colaborador — útil para bugs
          cross-stack o cuando necesitás una segunda opinión sin transferir
          el ownership.
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <SelectAssignee
          value={additionalDevEmail}
          onChange={setAdditionalDevEmail}
          label="Dev adicional"
          description="El dev que se suma. El asignado actual (si hay) queda intacto."
          isRequired
        />

        <Textarea
          size="sm"
          variant="bordered"
          label="Motivo (opcional)"
          minRows={3}
          value={reason}
          onValueChange={setReason}
          description="Contexto para el dev derivado: por qué lo necesitás y qué se espera de él."
        />

        {isSelfAssign && (
          <p className="text-xs text-danger">
            Ese dev ya es el asignado principal del bug.
          </p>
        )}
        {isMissing && (
          <p className="text-xs text-default-500">
            Elegí el dev adicional para armar el comando.
          </p>
        )}

        <ClaudeCodeCommandPreview
          command={command}
          helpText="Pegá esto en Claude Code para derivar el bug."
        />
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>Cerrar</Button>
      </footer>
    </div>
  );
}
