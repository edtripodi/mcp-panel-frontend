import { Button } from "@heroui/button";
import { Input, Textarea } from "@heroui/input";
import { useMemo, useState } from "react";
import type { PlanFull } from "../../../api/types";
import { ClaudeCodeCommandPreview } from "../../../components/ClaudeCodeCommandPreview";
import { formatToolCall } from "../../../lib/formatToolCall";

interface FormState {
  fix_summary_md: string;
  fix_commit_sha: string;
}

const INITIAL_FORM: FormState = {
  fix_summary_md: "",
  fix_commit_sha: "",
};

export interface PlanSetFixedFormProps {
  plan: PlanFull;
  onClose: () => void;
}

export function PlanSetFixedForm({ plan, onClose }: PlanSetFixedFormProps) {
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const setField = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((prev) => ({ ...prev, [k]: v }));

  const command = useMemo(() => {
    const args: Record<string, unknown> = {
      plan_id: plan.id,
      fix_summary_md: form.fix_summary_md,
    };
    if (form.fix_commit_sha.trim()) {
      args.fix_commit_sha = form.fix_commit_sha.trim();
    }
    return formatToolCall("set_fixed", args);
  }, [form, plan.id]);

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Marcar bug #{plan.id} como fixed
        </h2>
        <p className="text-xs text-default-500 mt-1">{plan.title}</p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <p className="text-sm text-default-700">
          Armá el comando <code>set_fixed</code> y pegalo en Claude Code para
          marcarlo. Pasa a status <code>done</code> + emite un evento
          {" "}<code>fixed</code> con el commit que lo resuelve.
        </p>

        <Textarea
          size="sm"
          variant="bordered"
          label="Resumen del fix (markdown)"
          isRequired
          minRows={5}
          value={form.fix_summary_md}
          onValueChange={(v) => setField("fix_summary_md", v)}
          description="Causa raíz + cambio aplicado + verificación."
        />

        <Input
          size="sm"
          variant="bordered"
          label="Commit SHA"
          value={form.fix_commit_sha}
          onValueChange={(v) => setField("fix_commit_sha", v)}
          description="Opcional. SHA del commit que aplica el fix."
        />

        <ClaudeCodeCommandPreview
          command={command}
          helpText="Pegá esto en Claude Code para marcar el bug como fixed."
        />
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>Cerrar</Button>
      </footer>
    </div>
  );
}
