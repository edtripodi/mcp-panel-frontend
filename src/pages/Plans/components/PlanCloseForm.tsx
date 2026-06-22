import { Button } from "@heroui/button";
import { Input, Textarea } from "@heroui/input";
import { Select, SelectItem } from "@heroui/select";
import { Switch } from "@heroui/switch";
import { useMemo, useState } from "react";
import type { PlanFull } from "../../../api/types";
import { ClaudeCodeCommandPreview } from "../../../components/ClaudeCodeCommandPreview";
import { formatToolCall } from "../../../lib/formatToolCall";

type E2eMode = "evidence" | "fallback" | "";
type Visibility = "internal" | "public";

interface FormState {
  closing_note_md: string;
  e2e_mode: E2eMode;
  e2e_evidence_md: string;
  e2e_fallback_reason: string;
  docs_status: string;
  notify_consumers: boolean;
  fe_changelog_md: string;
  git_branch: string;
  git_head_sha: string;
  visibility: Visibility;
}

const INITIAL_FORM: FormState = {
  closing_note_md: "",
  e2e_mode: "",
  e2e_evidence_md: "",
  e2e_fallback_reason: "",
  docs_status: "",
  notify_consumers: false,
  fe_changelog_md: "",
  git_branch: "",
  git_head_sha: "",
  visibility: "internal",
};

export interface PlanCloseFormProps {
  plan: PlanFull;
  onClose: () => void;
}

export function PlanCloseForm({ plan, onClose }: PlanCloseFormProps) {
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const setField = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((prev) => ({ ...prev, [k]: v }));

  // Gates obligatorios para `kind=plan|task` en `scope_type=service`:
  // el server exige e2e_evidence_md o e2e_fallback_reason + docs_status.
  const gatesApply =
    (plan.kind === "plan" || plan.kind === "task") &&
    plan.scope_type === "service";
  const supportsNotify = plan.scope_type === "service";

  const command = useMemo(() => {
    const args: Record<string, unknown> = { plan_id: plan.id };
    if (form.closing_note_md.trim()) args.closing_note_md = form.closing_note_md;
    if (form.e2e_mode === "evidence" && form.e2e_evidence_md.trim()) {
      args.e2e_evidence_md = form.e2e_evidence_md;
    } else if (form.e2e_mode === "fallback" && form.e2e_fallback_reason.trim()) {
      args.e2e_fallback_reason = form.e2e_fallback_reason;
    }
    if (form.docs_status.trim()) args.docs_status = form.docs_status;
    if (supportsNotify && form.notify_consumers) {
      args.notify_consumers = true;
      if (form.fe_changelog_md.trim()) args.fe_changelog_md = form.fe_changelog_md;
    }
    if (form.git_branch.trim()) args.git_branch = form.git_branch.trim();
    if (form.git_head_sha.trim()) args.git_head_sha = form.git_head_sha.trim();
    if (form.visibility !== "internal") args.visibility = form.visibility;
    return formatToolCall("close_plan", args);
  }, [form, plan.id, supportsNotify]);

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Cerrar plan #{plan.id}
        </h2>
        <p className="text-xs text-default-500 mt-1">{plan.title}</p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <p className="text-sm text-default-700">
          Armá el comando <code>close_plan</code> y pegalo en Claude Code para
          cerrarlo. El server hace gate E2E + log consolidado + propagación
          opt-in a FEs consumidores.
        </p>

        <Textarea
          size="sm"
          variant="bordered"
          label="Resumen del cierre (markdown)"
          minRows={3}
          value={form.closing_note_md}
          onValueChange={(v) => setField("closing_note_md", v)}
          description="Opcional. Qué dejó hecho este plan al cerrarse. Va al log consolidado."
        />

        {gatesApply && (
          <div className="space-y-3 border-2 border-warning-200 bg-warning-50 rounded-md p-3">
            <div>
              <p className="text-xs font-semibold text-warning-700 uppercase mb-1">
                Gates obligatorios
              </p>
              <p className="text-xs text-default-600">
                Este plan es <code>{plan.kind}</code> sobre un service
                ({plan.scope_id}). El server exige justificar E2E + estado de la doc.
              </p>
            </div>

            <Select
              size="sm"
              variant="bordered"
              label="Cómo verificaste el cambio E2E"
              isRequired
              selectedKeys={form.e2e_mode ? new Set([form.e2e_mode]) : new Set()}
              onSelectionChange={(keys) => {
                const k = Array.from(keys)[0] as E2eMode | undefined;
                setField("e2e_mode", k ?? "");
              }}
              aria-label="Modo E2E"
            >
              <SelectItem key="evidence" textValue="Tengo evidencia E2E">
                Tengo evidencia E2E
              </SelectItem>
              <SelectItem key="fallback" textValue="No pude correr E2E">
                No pude correr E2E (justifico)
              </SelectItem>
            </Select>

            {form.e2e_mode === "evidence" && (
              <Textarea
                size="sm"
                variant="bordered"
                label="Evidencia E2E (markdown)"
                isRequired
                minRows={3}
                value={form.e2e_evidence_md}
                onValueChange={(v) => setField("e2e_evidence_md", v)}
                description="Qué smoke / test E2E corriste contra sandbox o staging y qué viste."
              />
            )}
            {form.e2e_mode === "fallback" && (
              <Textarea
                size="sm"
                variant="bordered"
                label="Razón del fallback"
                isRequired
                minRows={3}
                value={form.e2e_fallback_reason}
                onValueChange={(v) => setField("e2e_fallback_reason", v)}
                description="Por qué no se pudo correr E2E (ej. dependencia externa caída, no aplica al cambio, etc.)."
              />
            )}

            <Textarea
              size="sm"
              variant="bordered"
              label="Estado de la documentación"
              isRequired
              minRows={2}
              value={form.docs_status}
              onValueChange={(v) => setField("docs_status", v)}
              description='Qué docs tocaste o "sin cambio de contrato" si no hubo. mcp_sync NO detecta cambios sobre endpoints existentes — declararlo explícito.'
            />
          </div>
        )}

        {supportsNotify && (
          <div className="space-y-3 border border-default-200 rounded-md p-3">
            <Switch
              size="sm"
              isSelected={form.notify_consumers}
              onValueChange={(v) => setField("notify_consumers", v)}
            >
              <span className="text-xs">
                Notificar a los FEs que consumen <code>{plan.scope_id}</code>
              </span>
            </Switch>
            {form.notify_consumers && (
              <Textarea
                size="sm"
                variant="bordered"
                label="FE changelog (markdown)"
                minRows={4}
                value={form.fe_changelog_md}
                onValueChange={(v) => setField("fe_changelog_md", v)}
                description="Qué tiene que HACER el FE para integrar este cambio. Se inserta como directive en cada FE consumidor."
              />
            )}
          </div>
        )}

        <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6">
          <div className="col-span-4 md:col-span-4 xl:col-span-6">
            <Input
              size="sm"
              variant="bordered"
              label="Git branch"
              value={form.git_branch}
              onValueChange={(v) => setField("git_branch", v)}
              description="Opcional. Branch del trabajo."
            />
          </div>
          <div className="col-span-4 md:col-span-4 xl:col-span-6">
            <Input
              size="sm"
              variant="bordered"
              label="Git HEAD SHA"
              value={form.git_head_sha}
              onValueChange={(v) => setField("git_head_sha", v)}
              description="Opcional. SHA del HEAD al momento de cerrar."
            />
          </div>
        </div>

        <Select
          size="sm"
          variant="bordered"
          label="Visibilidad del log consolidado"
          selectedKeys={new Set([form.visibility])}
          onSelectionChange={(keys) => {
            const v = Array.from(keys)[0] as Visibility | undefined;
            if (v) setField("visibility", v);
          }}
          description="`internal`: lo ven solo miembros del team. `public`: cualquier dev con read sobre el scope."
          aria-label="Visibilidad"
        >
          <SelectItem key="internal">internal</SelectItem>
          <SelectItem key="public">public</SelectItem>
        </Select>

        <ClaudeCodeCommandPreview
          command={command}
          helpText="Pegá esto en Claude Code para cerrar el plan."
        />
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>Cerrar</Button>
      </footer>
    </div>
  );
}
