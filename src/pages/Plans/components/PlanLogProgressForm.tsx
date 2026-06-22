import { Button } from "@heroui/button";
import { Textarea } from "@heroui/input";
import { Select, SelectItem } from "@heroui/select";
import { useMemo, useState } from "react";
import type { PlanFull } from "../../../api/types";
import { ClaudeCodeCommandPreview } from "../../../components/ClaudeCodeCommandPreview";
import { formatToolCall } from "../../../lib/formatToolCall";

type Visibility = "internal" | "public";

interface FormState {
  body_md: string;
  visibility: Visibility;
}

const INITIAL_FORM: FormState = {
  body_md: "",
  visibility: "public",
};

export interface PlanLogProgressFormProps {
  plan: PlanFull;
  onClose: () => void;
}

export function PlanLogProgressForm({
  plan, onClose,
}: PlanLogProgressFormProps) {
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const setField = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((prev) => ({ ...prev, [k]: v }));

  const command = useMemo(() => formatToolCall("log_progress", {
    plan_id: plan.id,
    body_md: form.body_md,
    visibility: form.visibility,
  }), [form, plan.id]);

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Log progress · #{plan.id}
        </h2>
        <p className="text-xs text-default-500 mt-1">{plan.title}</p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <Textarea
          size="sm"
          variant="bordered"
          label="Avance (markdown)"
          isRequired
          minRows={6}
          value={form.body_md}
          onValueChange={(v) => setField("body_md", v)}
          description="Qué se hizo, archivos/commits, pendiente."
        />

        <Select
          size="sm"
          variant="bordered"
          label="Visibilidad"
          selectedKeys={new Set([form.visibility])}
          onSelectionChange={(keys) => {
            const v = Array.from(keys)[0] as Visibility | undefined;
            if (v) setField("visibility", v);
          }}
          description="`public` lo ven todos los teams; `internal` queda dentro del team del plan."
          aria-label="Visibilidad del progress"
        >
          <SelectItem key="public">public</SelectItem>
          <SelectItem key="internal">internal</SelectItem>
        </Select>

        <ClaudeCodeCommandPreview
          command={command}
          helpText="Pegá esto en Claude Code para registrar el avance."
        />
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>Cerrar</Button>
      </footer>
    </div>
  );
}
