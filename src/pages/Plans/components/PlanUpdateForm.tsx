import { Button } from "@heroui/button";
import { Input, Textarea } from "@heroui/input";
import { Select, SelectItem } from "@heroui/select";
import { useMemo, useState } from "react";
import { PLAN_PRIORITY_LABELS, PLAN_STATUS_LABELS } from "../../../api/labels";
import {
  PLAN_PRIORITY_VALUES, PLAN_STATUS_VALUES,
  type PlanFull, type PlanPriority, type PlanStatus,
} from "../../../api/types";
import { ClaudeCodeCommandPreview } from "../../../components/ClaudeCodeCommandPreview";
import { formatToolCall } from "../../../lib/formatToolCall";

interface FormState {
  title: string;
  body_md: string;
  status: PlanStatus;
  priority: PlanPriority;
  git_branch: string;
}

export interface PlanUpdateFormProps {
  plan: PlanFull;
  onClose: () => void;
}

export function PlanUpdateForm({ plan, onClose }: PlanUpdateFormProps) {
  const [form, setForm] = useState<FormState>(() => ({
    title: plan.title ?? "",
    body_md: plan.body_md ?? "",
    status: plan.status,
    priority: plan.priority ?? "med",
    git_branch: plan.git_branch ?? "",
  }));
  const setField = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((prev) => ({ ...prev, [k]: v }));

  const command = useMemo(() => {
    // Solo enviamos campos modificados respecto del plan original.
    const args: Record<string, unknown> = { plan_id: plan.id };
    if (form.title !== plan.title) args.title = form.title.trim();
    if (form.body_md !== plan.body_md) args.body_md = form.body_md;
    if (form.status !== plan.status) args.status = form.status;
    if (form.priority !== plan.priority) args.priority = form.priority;
    if (form.git_branch !== (plan.git_branch ?? "")) {
      args.git_branch = form.git_branch.trim() === ""
        ? null
        : form.git_branch.trim();
    }
    return formatToolCall("update_plan", args);
  }, [form, plan]);

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Editar plan #{plan.id}
        </h2>
        <p className="text-xs text-default-500 mt-1">
          Armá el comando <code>update_plan</code> con los campos modificados
          y pegalo en Claude Code. Para cerrar el plan definitivamente usá la
          acción Cerrar — hace gates E2E adicionales.
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <Input
          size="sm"
          variant="bordered"
          label="Título"
          isRequired
          value={form.title}
          onValueChange={(v) => setField("title", v)}
        />
        <Textarea
          size="sm"
          variant="bordered"
          label="Body (markdown)"
          minRows={6}
          value={form.body_md}
          onValueChange={(v) => setField("body_md", v)}
        />
        <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6">
          <div className="col-span-4 md:col-span-4 xl:col-span-4">
            <Select
              size="sm"
              variant="bordered"
              label="Estado"
              selectedKeys={new Set([form.status])}
              onSelectionChange={(keys) => {
                const s = Array.from(keys)[0] as PlanStatus | undefined;
                if (s) setField("status", s);
              }}
              aria-label="Estado"
            >
              {PLAN_STATUS_VALUES.map((s) => (
                <SelectItem key={s} textValue={PLAN_STATUS_LABELS[s]}>
                  {PLAN_STATUS_LABELS[s]}
                </SelectItem>
              ))}
            </Select>
          </div>
          <div className="col-span-4 md:col-span-4 xl:col-span-4">
            <Select
              size="sm"
              variant="bordered"
              label="Prioridad"
              selectedKeys={new Set([form.priority])}
              onSelectionChange={(keys) => {
                const p = Array.from(keys)[0] as PlanPriority | undefined;
                if (p) setField("priority", p);
              }}
              aria-label="Prioridad"
            >
              {PLAN_PRIORITY_VALUES.map((p) => (
                <SelectItem key={p} textValue={PLAN_PRIORITY_LABELS[p]}>
                  {PLAN_PRIORITY_LABELS[p]}
                </SelectItem>
              ))}
            </Select>
          </div>
          <div className="col-span-4 md:col-span-8 xl:col-span-4">
            <Input
              size="sm"
              variant="bordered"
              label="Git branch"
              value={form.git_branch}
              onValueChange={(v) => setField("git_branch", v)}
            />
          </div>
        </div>

        <ClaudeCodeCommandPreview
          command={command}
          helpText="Pegá esto en Claude Code para aplicar los cambios."
        />
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>Cerrar</Button>
      </footer>
    </div>
  );
}
