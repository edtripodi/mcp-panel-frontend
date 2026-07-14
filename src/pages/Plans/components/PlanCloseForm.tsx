import { Button } from "@heroui/button";
import { Input, Textarea } from "@heroui/input";
import { Select, SelectItem } from "@heroui/select";
import { Switch } from "@heroui/switch";
import { AlertTriangle } from "lucide-react";
import { useMemo, useState } from "react";
import type { PlanFull } from "../../../api/types";
import { ClaudeCodeCommandPreview } from "../../../components/ClaudeCodeCommandPreview";
import { formatToolCall } from "../../../lib/formatToolCall";

type E2eMode = "evidence" | "fallback";
type Visibility = "internal" | "public";

interface FormState {
  visibility: Visibility;
  e2e_mode: E2eMode;
  e2e_evidence_md: string;
  e2e_fallback_reason: string;
  docs_status: string;
  closing_note_md: string;
  git_branch: string;
  git_head_sha: string;
  notify_consumers: boolean;
  fe_changelog_md: string;
}

function initialForm(plan: PlanFull): FormState {
  return {
    visibility: "internal",
    e2e_mode: "evidence",
    e2e_evidence_md: "",
    e2e_fallback_reason: "",
    docs_status: "",
    closing_note_md: "",
    git_branch: plan.git_branch ?? "",
    git_head_sha: "",
    notify_consumers: false,
    fe_changelog_md: "",
  };
}

export interface PlanCloseFormProps {
  plan: PlanFull;
  onClose: () => void;
}

export function PlanCloseForm({ plan, onClose }: PlanCloseFormProps) {
  const [form, setForm] = useState<FormState>(() => initialForm(plan));
  const setField = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((prev) => ({ ...prev, [k]: v }));

  const isServiceScope = plan.scope_type === "service";

  const command = useMemo(() => {
    const args: Record<string, unknown> = {
      plan_id: plan.id,
      visibility: form.visibility,
    };
    if (form.e2e_mode === "evidence") {
      if (form.e2e_evidence_md.trim()) {
        args.e2e_evidence_md = form.e2e_evidence_md;
      }
    } else if (form.e2e_fallback_reason.trim()) {
      args.e2e_fallback_reason = form.e2e_fallback_reason;
    }
    if (form.docs_status.trim()) args.docs_status = form.docs_status;
    if (form.closing_note_md.trim()) args.closing_note_md = form.closing_note_md;
    if (form.git_branch.trim()) args.git_branch = form.git_branch.trim();
    if (form.git_head_sha.trim()) args.git_head_sha = form.git_head_sha.trim();
    if (isServiceScope && form.notify_consumers) {
      args.notify_consumers = true;
      if (form.fe_changelog_md.trim()) {
        args.fe_changelog_md = form.fe_changelog_md;
      }
    }
    return formatToolCall("close_plan", args);
  }, [form, plan.id, isServiceScope]);

  const missingEvidence =
    form.e2e_mode === "evidence"
      ? form.e2e_evidence_md.trim() === ""
      : form.e2e_fallback_reason.trim() === "";
  const missingDocs = form.docs_status.trim() === "";
  const missingFeChangelog =
    isServiceScope &&
    form.notify_consumers &&
    form.fe_changelog_md.trim() === "";

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Cerrar plan #{plan.id}
        </h2>
        <p className="text-xs text-default-500 mt-1">{plan.title}</p>
        <p className="text-xs text-default-500 mt-2">
          Armá el comando <code>close_plan</code> y pegalo en Claude Code para
          cerrarlo con gates: E2E (evidencia real o fallback) + docs status +
          log de progreso consolidado. Si es un plan de{" "}
          <em>service</em> y marcás <em>notify_consumers</em>, se emite un{" "}
          <em>directive</em> a los FE que lo consumen.
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <Select
          size="sm"
          variant="bordered"
          label="Visibilidad del log consolidado"
          selectedKeys={new Set([form.visibility])}
          onSelectionChange={(keys) => {
            const v = Array.from(keys)[0] as Visibility | undefined;
            if (v) setField("visibility", v);
          }}
          description="internal = solo el team dueño. public = visible a devs consumers downstream."
          aria-label="Visibilidad"
        >
          <SelectItem key="internal" textValue="internal">internal</SelectItem>
          <SelectItem key="public" textValue="public">public</SelectItem>
        </Select>

        <div className="space-y-2">
          <Select
            size="sm"
            variant="bordered"
            label="Gate E2E"
            isRequired
            selectedKeys={new Set([form.e2e_mode])}
            onSelectionChange={(keys) => {
              const v = Array.from(keys)[0] as E2eMode | undefined;
              if (v) setField("e2e_mode", v);
            }}
            aria-label="Modo de evidencia E2E"
          >
            <SelectItem key="evidence" textValue="Con evidencia E2E real">
              Con evidencia E2E real
            </SelectItem>
            <SelectItem key="fallback" textValue="Con fallback">
              Con fallback (no pudo correrse)
            </SelectItem>
          </Select>
          {form.e2e_mode === "evidence" ? (
            <Textarea
              size="sm"
              variant="bordered"
              label="Evidencia E2E (markdown)"
              isRequired
              minRows={4}
              value={form.e2e_evidence_md}
              onValueChange={(v) => setField("e2e_evidence_md", v)}
              description="Comando/curl/screenshot que verifica el cambio end-to-end."
            />
          ) : (
            <Textarea
              size="sm"
              variant="bordered"
              label="Motivo del fallback"
              isRequired
              minRows={3}
              value={form.e2e_fallback_reason}
              onValueChange={(v) => setField("e2e_fallback_reason", v)}
              description="Por qué no se pudo correr el E2E (dependencia externa, staging caído, etc.)."
            />
          )}
        </div>

        <Textarea
          size="sm"
          variant="bordered"
          label="Docs status"
          isRequired
          minRows={2}
          value={form.docs_status}
          onValueChange={(v) => setField("docs_status", v)}
          description="Qué docs tocaste, o 'sin cambio de contrato' si no aplica. mcp_sync no detecta cambios sobre endpoints existentes."
        />

        <Textarea
          size="sm"
          variant="bordered"
          label="Nota de cierre (opcional)"
          minRows={2}
          value={form.closing_note_md}
          onValueChange={(v) => setField("closing_note_md", v)}
          description="Contexto adicional para el log consolidado."
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Input
            size="sm"
            variant="bordered"
            label="Git branch"
            value={form.git_branch}
            onValueChange={(v) => setField("git_branch", v)}
            description="Opcional."
          />
          <Input
            size="sm"
            variant="bordered"
            label="Git head SHA"
            value={form.git_head_sha}
            onValueChange={(v) => setField("git_head_sha", v)}
            description="Opcional."
          />
        </div>

        {isServiceScope && (
          <div className="border border-divider rounded-md p-3 space-y-3">
            <Switch
              size="sm"
              isSelected={form.notify_consumers}
              onValueChange={(v) => setField("notify_consumers", v)}
            >
              <span className="text-sm">
                Notificar a los FE que consumen este service
              </span>
            </Switch>
            {form.notify_consumers && (
              <>
                <div className="bg-warning-50 border border-warning-200 rounded-md p-3 flex gap-2">
                  <AlertTriangle
                    size={16}
                    className="text-warning shrink-0 mt-0.5"
                  />
                  <p className="text-xs text-warning-700">
                    Se emite un <code>directive</code> "Integrar cambios de{" "}
                    <code>{plan.scope_id}</code>" a cada FE consumidor. El
                    changelog debe describir qué tiene que HACER el FE.
                  </p>
                </div>
                <Textarea
                  size="sm"
                  variant="bordered"
                  label="FE changelog (markdown)"
                  isRequired
                  minRows={4}
                  value={form.fe_changelog_md}
                  onValueChange={(v) => setField("fe_changelog_md", v)}
                  description="Contrato del cambio desde la vista del FE: endpoint tocado, campos nuevos/removidos, acciones concretas."
                />
              </>
            )}
          </div>
        )}

        {(missingEvidence || missingDocs || missingFeChangelog) && (
          <div className="text-xs text-default-500">
            Completá los campos requeridos para armar el comando.
          </div>
        )}

        <ClaudeCodeCommandPreview
          command={command}
          helpText="Pegá esto en Claude Code para ejecutar el cierre. El backend valida los gates y rechaza si faltan campos requeridos."
        />
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>Cerrar</Button>
      </footer>
    </div>
  );
}
