import { Button } from "@heroui/button";
import { Input } from "@heroui/input";
import { Select, SelectItem } from "@heroui/select";
import { useMemo, useState } from "react";
import { UserCheck } from "lucide-react";
import type { PlanFull } from "../../../api/types";
import { ClaudeCodeCommandPreview } from "../../../components/ClaudeCodeCommandPreview";
import { SelectAssignee } from "../../../components/SelectAssignee";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import { formatToolCall } from "../../../lib/formatToolCall";

type AssignTarget = "dev" | "team";

interface FormState {
  target: AssignTarget;
  assigned_dev_email: string;
  assigned_team_role_slug: string;
}

const INITIAL_FORM: FormState = {
  target: "dev",
  assigned_dev_email: "",
  assigned_team_role_slug: "",
};

export interface PlanAssignFormProps {
  plan: PlanFull;
  onClose: () => void;
}

export function PlanAssignForm({ plan, onClose }: PlanAssignFormProps) {
  const { me } = useWorkspace();
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const setField = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((prev) => ({ ...prev, [k]: v }));

  const myEmail = me.email ?? "";
  // El plan ya está asignado al caller — el quick-action "Asignarme a mí"
  // dejaría de tener sentido (sería un no-op). Lo ocultamos.
  const alreadyMine =
    !!myEmail && (plan.assignee?.email === myEmail);
  const canSelfAssign = !!myEmail && !alreadyMine;

  const handleAssignToSelf = () => {
    setForm({
      target: "dev",
      assigned_dev_email: myEmail,
      assigned_team_role_slug: "",
    });
  };

  const command = useMemo(() => {
    const args: Record<string, unknown> = { plan_id: plan.id };
    if (form.target === "dev") {
      args.assigned_dev_email = form.assigned_dev_email;
    } else {
      args.assigned_team_role_slug = form.assigned_team_role_slug.trim();
    }
    return formatToolCall("assign_task", args);
  }, [form, plan.id]);

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Reasignar plan #{plan.id}
        </h2>
        <p className="text-xs text-default-500 mt-1">
          Armá el comando <code>assign_task</code> y pegalo en Claude Code.
          Asignar a un dev requiere capability <code>assign_to_others</code>;
          asignarte a vos mismo o al team es libre.
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        {canSelfAssign && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="flat"
              color="primary"
              startContent={<UserCheck size={14} />}
              onPress={handleAssignToSelf}
            >
              Asignarme a mí
            </Button>
            <span className="text-xs text-default-500">
              Atajo del flujo de Claim: setea el target en tu email.
            </span>
          </div>
        )}

        <Select
          size="sm"
          variant="bordered"
          label="Target"
          selectedKeys={new Set([form.target])}
          onSelectionChange={(keys) => {
            const k = Array.from(keys)[0] as AssignTarget | undefined;
            if (k) setField("target", k);
          }}
          aria-label="Tipo de target"
        >
          <SelectItem key="dev">Un dev específico</SelectItem>
          <SelectItem key="team">Un team role</SelectItem>
        </Select>

        {form.target === "dev" && (
          <SelectAssignee
            value={form.assigned_dev_email}
            onChange={(email) => setField("assigned_dev_email", email)}
            label="Dev"
            placeholder="Buscar dev habilitado…"
            isRequired
          />
        )}
        {form.target === "team" && (
          <Input
            size="sm"
            variant="bordered"
            label="Team role slug"
            placeholder="ej. backend-tracking"
            value={form.assigned_team_role_slug}
            onValueChange={(v) => setField("assigned_team_role_slug", v)}
            description="El plan queda en el unread del team — el primer miembro hace claim."
            isRequired
          />
        )}

        <ClaudeCodeCommandPreview
          command={command}
          helpText="Pegá esto en Claude Code para aplicar la asignación."
        />
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>Cerrar</Button>
      </footer>
    </div>
  );
}
