import { Button } from "@heroui/button";
import { Input, Textarea } from "@heroui/input";
import { useMemo, useState } from "react";
import type { PlanFull } from "../../../api/types";
import { ClaudeCodeCommandPreview } from "../../../components/ClaudeCodeCommandPreview";
import { formatToolCall } from "../../../lib/formatToolCall";

interface FormState {
  summary_md: string;
  branch: string;
  commit_sha: string;
}

const INITIAL: FormState = {
  summary_md: "",
  branch: "",
  commit_sha: "",
};

export interface PlanMarkReadyReviewFormProps {
  plan: PlanFull;
  onClose: () => void;
}

export function PlanMarkReadyReviewForm({
  plan, onClose,
}: PlanMarkReadyReviewFormProps) {
  const [form, setForm] = useState<FormState>(INITIAL);
  const setField = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((prev) => ({ ...prev, [k]: v }));

  const command = useMemo(() => {
    const params: Record<string, unknown> = {
      plan_id: plan.id,
      summary_md: form.summary_md,
    };
    if (form.branch.trim()) params.branch = form.branch.trim();
    if (form.commit_sha.trim()) params.commit_sha = form.commit_sha.trim();
    return formatToolCall("ticket_op", {
      operation: "mark_ready_review",
      params,
    });
  }, [form, plan.id]);

  const isMissing = form.summary_md.trim() === "";

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Marcar listo para review — bug #{plan.id}
        </h2>
        <p className="text-xs text-default-500 mt-1">{plan.title}</p>
        <p className="text-xs text-default-500 mt-2">
          <code>ticket_op mark_ready_review</code> señala que el bot terminó
          su corrida y hay una rama lista para merge humano. Es el override
          manual — el bot lo emite solo cuando termina naturalmente.
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <Textarea
          size="sm"
          variant="bordered"
          label="Resumen del fix (markdown)"
          isRequired
          minRows={4}
          value={form.summary_md}
          onValueChange={(v) => setField("summary_md", v)}
          description="Causa raíz + cambio aplicado + qué debe verificar el reviewer humano."
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Input
            size="sm"
            variant="bordered"
            label="Branch"
            value={form.branch}
            onValueChange={(v) => setField("branch", v)}
            description="Opcional. Ej. bot/fix-1234."
          />
          <Input
            size="sm"
            variant="bordered"
            label="Commit SHA"
            value={form.commit_sha}
            onValueChange={(v) => setField("commit_sha", v)}
            description="Opcional. Head del branch."
          />
        </div>

        {isMissing && (
          <p className="text-xs text-default-500">
            El resumen es requerido para armar el comando.
          </p>
        )}

        <ClaudeCodeCommandPreview
          command={command}
          helpText="Pegá esto en Claude Code para marcar el bug listo para review."
        />
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>Cerrar</Button>
      </footer>
    </div>
  );
}
