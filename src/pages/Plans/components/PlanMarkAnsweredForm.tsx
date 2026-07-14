import { Button } from "@heroui/button";
import { Textarea } from "@heroui/input";
import { useMemo, useState } from "react";
import type { PlanFull } from "../../../api/types";
import { ClaudeCodeCommandPreview } from "../../../components/ClaudeCodeCommandPreview";
import { formatToolCall } from "../../../lib/formatToolCall";

export interface PlanMarkAnsweredFormProps {
  plan: PlanFull;
  onClose: () => void;
}

export function PlanMarkAnsweredForm({
  plan, onClose,
}: PlanMarkAnsweredFormProps) {
  const [response, setResponse] = useState("");

  const command = useMemo(
    () =>
      formatToolCall("ticket_op", {
        operation: "mark_answered",
        params: { plan_id: plan.id, response_md: response },
      }),
    [plan.id, response],
  );

  const isMissing = response.trim() === "";

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Responder sin fix — bug #{plan.id}
        </h2>
        <p className="text-xs text-default-500 mt-1">{plan.title}</p>
        <p className="text-xs text-default-500 mt-2">
          <code>ticket_op mark_answered</code> señala que el bot investigó
          el bug y no amerita corrección — la respuesta va al reporter. Pasa
          a estado <code>answered</code>. Es el override manual del flow del
          bot.
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <Textarea
          size="sm"
          variant="bordered"
          label="Respuesta al reporter (markdown)"
          isRequired
          minRows={5}
          value={response}
          onValueChange={setResponse}
          description="Qué encontró el bot y por qué no amerita corrección. Se le manda al reporter directamente."
        />

        {isMissing && (
          <p className="text-xs text-default-500">
            La respuesta es requerida para armar el comando.
          </p>
        )}

        <ClaudeCodeCommandPreview
          command={command}
          helpText="Pegá esto en Claude Code para cerrar el bug como answered."
        />
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>Cerrar</Button>
      </footer>
    </div>
  );
}
