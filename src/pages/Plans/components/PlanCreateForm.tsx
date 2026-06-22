import { Button } from "@heroui/button";
import { Input, Textarea } from "@heroui/input";
import { Select, SelectItem } from "@heroui/select";
import { Switch } from "@heroui/switch";
import { Tooltip } from "@heroui/tooltip";
import { useMemo, useState } from "react";
import {
  PLAN_KIND_LABELS, PLAN_PRIORITY_LABELS,
} from "../../../api/labels";
import {
  PLAN_KIND_VALUES, PLAN_PRIORITY_VALUES,
  type PlanKind, type PlanPriority, type ScopeType,
} from "../../../api/types";
import { ClaudeCodeCommandPreview } from "../../../components/ClaudeCodeCommandPreview";
import { LocalDevAutocomplete } from "../../../components/LocalDevAutocomplete";
import { formatToolCall } from "../../../lib/formatToolCall";
import { ScopeFilter } from "./ScopeFilter";
import { SelectParentPlan } from "./SelectParentPlan";
import { SelectSprint } from "./SelectSprint";

// Por directiva del backend (gotcha del endpoint /mcp/mcp), el FE de
// management no debe consumir el transport. Las tools de lifecycle que NO
// tienen REST mirror (create_plan, close_plan, etc.) se rinden como
// comandos listos para pegar en Claude Code.

interface FormState {
  kind: PlanKind | "";
  scope_type: ScopeType | "";
  scope_id: string;
  title: string;
  body_md: string;
  priority: PlanPriority;
  /** Toggle "Modo avanzado" — persiste en localStorage para que la elección
   *  del usuario se mantenga entre aperturas del modal. */
  isAdvanced: boolean;
  // Campos avanzados
  assigned_dev_email: string;
  parent_plan_id: number | null;
  sprint_id: number | null;
  git_branch: string;
}

const ADVANCED_STORAGE_KEY = "mcp-panel:plans:create-advanced";

function readAdvanced(): boolean {
  try {
    return localStorage.getItem(ADVANCED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeAdvanced(v: boolean) {
  try {
    localStorage.setItem(ADVANCED_STORAGE_KEY, v ? "1" : "0");
  } catch {
    // best effort
  }
}

const INITIAL_FORM = (): FormState => ({
  kind: "",
  scope_type: "",
  scope_id: "",
  title: "",
  body_md: "",
  priority: "med",
  isAdvanced: readAdvanced(),
  assigned_dev_email: "",
  parent_plan_id: null,
  sprint_id: null,
  git_branch: "",
});

export interface PlanCreateFormProps {
  onClose: () => void;
}

export function PlanCreateForm({ onClose }: PlanCreateFormProps) {
  // Regla 6: estado único.
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const setField = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((prev) => ({ ...prev, [k]: v }));

  const handleToggleAdvanced = (v: boolean) => {
    writeAdvanced(v);
    setField("isAdvanced", v);
  };

  // Live preview del comando MCP tool — los campos vacíos se filtran solos.
  const command = useMemo(() => {
    const args: Record<string, unknown> = {
      kind: form.kind,
      scope_type: form.scope_type,
      scope_id: form.scope_id,
      title: form.title.trim(),
      body_md: form.body_md,
      priority: form.priority,
    };
    if (form.isAdvanced) {
      args.assigned_dev_email = form.assigned_dev_email;
      if (form.parent_plan_id !== null) args.parent_plan_id = form.parent_plan_id;
      if (form.sprint_id !== null) args.sprint_id = form.sprint_id;
      args.git_branch = form.git_branch.trim();
    }
    return formatToolCall("create_plan", args);
  }, [form]);

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex items-start justify-between gap-3 flex-shrink-0">
        <div>
          <h2 className="text-lg md:text-xl font-semibold text-foreground">
            Crear plan
          </h2>
          <p className="text-xs text-default-500 mt-1">
            Armá el comando <code>create_plan</code> y pegalo en Claude Code
            para ejecutarlo. Los campos vacíos no se incluyen.
          </p>
        </div>
        <Tooltip content="Habilita campos extra: assignee, sub-plan padre, sprint, branch de git.">
          <div>
            <Switch
              size="sm"
              isSelected={form.isAdvanced}
              onValueChange={handleToggleAdvanced}
            >
              <span className="text-xs">Modo avanzado</span>
            </Switch>
          </div>
        </Tooltip>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6">
          <div className="col-span-4 md:col-span-4 xl:col-span-6">
            <Select
              size="sm"
              variant="bordered"
              label="Tipo"
              isRequired
              selectedKeys={form.kind ? new Set([form.kind]) : new Set()}
              onSelectionChange={(keys) => {
                const k = Array.from(keys)[0] as PlanKind | undefined;
                if (k) setField("kind", k);
              }}
              description="Directiva: trabajo a integrar desde otro team. Plan: trabajo coordinado multi-step. Tarea: sub-plan acotado. Bug: fix puntual."
              aria-label="Tipo del plan"
            >
              {PLAN_KIND_VALUES.map((k) => (
                <SelectItem key={k} textValue={PLAN_KIND_LABELS[k]}>
                  {PLAN_KIND_LABELS[k]}
                </SelectItem>
              ))}
            </Select>
          </div>
          <div className="col-span-4 md:col-span-4 xl:col-span-6">
            <Select
              size="sm"
              variant="bordered"
              label="Prioridad"
              isRequired
              selectedKeys={new Set([form.priority])}
              onSelectionChange={(keys) => {
                const p = Array.from(keys)[0] as PlanPriority | undefined;
                if (p) setField("priority", p);
              }}
              description="Crítica/Alta = bloquean otras tareas; Media = default; Baja = no urgente."
              aria-label="Prioridad"
            >
              {PLAN_PRIORITY_VALUES.map((p) => (
                <SelectItem key={p} textValue={PLAN_PRIORITY_LABELS[p]}>
                  {PLAN_PRIORITY_LABELS[p]}
                </SelectItem>
              ))}
            </Select>
          </div>
        </div>

        <div>
          <ScopeFilter
            scopeType={form.scope_type}
            scopeId={form.scope_id}
            onChange={(next) => setForm((prev) => ({ ...prev, ...next }))}
          />
          <p className="text-xs text-default-500 mt-1">
            Dónde vive el plan: un servicio backend, un proyecto frontend, un
            flujo cross-stack, o global.
          </p>
        </div>

        <Input
          size="sm"
          variant="bordered"
          label="Título"
          isRequired
          value={form.title}
          onValueChange={(v) => setField("title", v)}
          description="Resumen corto: una línea descriptiva del trabajo."
        />

        <Textarea
          size="sm"
          variant="bordered"
          label="Body"
          isRequired
          minRows={6}
          value={form.body_md}
          onValueChange={(v) => setField("body_md", v)}
          description="Descripción completa en markdown (GFM). Contexto, fases, criterios de done, gotchas."
        />

        {form.isAdvanced && (
          <div className="space-y-3 border-t border-divider pt-4">
            <p className="text-xs font-semibold text-default-500 uppercase">
              Avanzado
            </p>
            <div>
              <LocalDevAutocomplete
                value={form.assigned_dev_email}
                onChange={(email) => setField("assigned_dev_email", email)}
                label="Assignee"
                placeholder="Dejar vacío = sin asignar"
              />
              <p className="text-xs text-default-500 mt-1">
                Dev que toma a cargo. Requiere capability <code>assign_to_others</code> si
                no sos vos. Si vacío, queda en el pool del team.
              </p>
            </div>
            <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6">
              <div className="col-span-4 md:col-span-4 xl:col-span-6">
                <SelectParentPlan
                  value={form.parent_plan_id}
                  onChange={(id) => setField("parent_plan_id", id)}
                  scopeType={form.scope_type || undefined}
                  scopeId={form.scope_id || undefined}
                />
              </div>
              <div className="col-span-4 md:col-span-4 xl:col-span-6">
                <SelectSprint
                  value={form.sprint_id}
                  onChange={(id) => setField("sprint_id", id)}
                  scopeType={form.scope_type || undefined}
                  scopeId={form.scope_id || undefined}
                  description="Sprint que lo cobija. Requerido para kind=plan/task fuera de hot-fix."
                />
              </div>
              <div className="col-span-4 md:col-span-8 xl:col-span-12">
                <Input
                  size="sm"
                  variant="bordered"
                  label="Git branch"
                  value={form.git_branch}
                  onValueChange={(v) => setField("git_branch", v)}
                  description="Branch dedicada para el trabajo. Si no la sabés, dejar vacío y completar después."
                />
              </div>
            </div>
          </div>
        )}

        <ClaudeCodeCommandPreview
          command={command}
          helpText="Comando actualizado en vivo según los campos. Copialo, pegalo en Claude Code y ejecutalo para crear el plan."
        />
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>Cerrar</Button>
      </footer>
    </div>
  );
}
