import { Button } from "@heroui/button";
import { DatePicker } from "@heroui/date-picker";
import { Input, Textarea } from "@heroui/input";
import { Select, SelectItem } from "@heroui/select";
import { useQuery } from "@tanstack/react-query";
import { type DateValue, getLocalTimeZone } from "@internationalized/date";
import { useMemo, useState } from "react";
import {
  PLAN_KIND_LABELS, PLAN_PRIORITY_LABELS,
} from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type {
  FrontendProjectLite, PlanPriority,
  ScopeType, ServiceLite, Team,
} from "../../../api/types";
import { PLAN_PRIORITY_VALUES } from "../../../api/types";
import { ClaudeCodeCommandPreview } from "../../../components/ClaudeCodeCommandPreview";
import { LocalDevAutocomplete } from "../../../components/LocalDevAutocomplete";
import { formatToolCall } from "../../../lib/formatToolCall";
import { SelectParentPlan } from "./SelectParentPlan";

type AssignMode = "auto" | "dev" | "team";
type DeadlineValue = DateValue | null;

interface FormState {
  symptom: string;
  steps_md: string;
  traceback: string;
  environment: string;
  scope_type: ScopeType | "";
  scope_id: string;
  title: string;
  priority: PlanPriority;
  deadline_at: DeadlineValue;
  related_plan_id: number | null;
  assign_mode: AssignMode;
  assigned_dev_email: string;
  assigned_team_role_slug: string;
}

const INITIAL_FORM: FormState = {
  symptom: "",
  steps_md: "",
  traceback: "",
  environment: "",
  scope_type: "",
  scope_id: "",
  title: "",
  priority: "med",
  deadline_at: null,
  related_plan_id: null,
  assign_mode: "auto",
  assigned_dev_email: "",
  assigned_team_role_slug: "",
};

function composeBody(s: FormState): string {
  const sections: string[] = [];
  if (s.symptom.trim()) {
    sections.push(`# Síntoma\n\n${s.symptom.trim()}`);
  }
  if (s.steps_md.trim()) {
    sections.push(`# Pasos para reproducir\n\n${s.steps_md.trim()}`);
  }
  if (s.traceback.trim()) {
    sections.push("# Traceback\n\n```\n" + s.traceback.trim() + "\n```");
  }
  if (s.environment.trim()) {
    sections.push(`# Contexto / entorno\n\n${s.environment.trim()}`);
  }
  return sections.join("\n\n");
}

function deadlineToIso(v: DeadlineValue): string | null {
  if (!v) return null;
  return v.toDate(getLocalTimeZone()).toISOString();
}

export interface PlanReportBugFormProps {
  onClose: () => void;
}

export function PlanReportBugForm({ onClose }: PlanReportBugFormProps) {
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const setField = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((prev) => ({ ...prev, [k]: v }));

  const command = useMemo(() => {
    const args: Record<string, unknown> = {
      scope_type: form.scope_type,
      scope_id: form.scope_id,
      title: form.title.trim(),
      body_md: composeBody(form),
      priority: form.priority,
    };
    const isoDeadline = deadlineToIso(form.deadline_at);
    if (isoDeadline) args.deadline_at = isoDeadline;
    if (form.related_plan_id !== null) args.related_plan_id = form.related_plan_id;
    if (form.assign_mode === "dev" && form.assigned_dev_email) {
      args.assigned_dev_email = form.assigned_dev_email;
    } else if (form.assign_mode === "team" && form.assigned_team_role_slug) {
      args.assigned_team_role_slug = form.assigned_team_role_slug.trim();
    }
    return formatToolCall("report_bug", args);
  }, [form]);

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Reportar bug
        </h2>
        <p className="text-xs text-default-500 mt-1">
          Q&amp;A guiado — el body se arma con secciones <code>Síntoma</code>,{" "}
          <code>Pasos</code>, <code>Traceback</code>, <code>Contexto</code>.
          Pegá el comando final en Claude Code para crear el bug.
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6">
          <div className="col-span-4 md:col-span-8 xl:col-span-12">
            <ScopePicker
              scopeType={form.scope_type}
              scopeId={form.scope_id}
              onChange={(next) => setForm((p) => ({ ...p, ...next }))}
            />
          </div>
        </div>

        <Input
          size="sm"
          variant="bordered"
          label="Título"
          isRequired
          value={form.title}
          onValueChange={(v) => setField("title", v)}
          description="Resumen accionable. Ej.: 'Login redirige a /api en lugar de /login después de SSO'."
        />

        <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6">
          <div className="col-span-4 md:col-span-4 xl:col-span-6">
            <Select
              size="sm"
              variant="bordered"
              label="Prioridad"
              selectedKeys={new Set([form.priority])}
              onSelectionChange={(keys) => {
                const p = Array.from(keys)[0] as PlanPriority | undefined;
                if (p) setField("priority", p);
              }}
              description="Crítica/Alta = bloquean; Media = default; Baja = no urgente."
              aria-label="Prioridad"
            >
              {PLAN_PRIORITY_VALUES.map((p) => (
                <SelectItem key={p} textValue={PLAN_PRIORITY_LABELS[p]}>
                  {PLAN_PRIORITY_LABELS[p]}
                </SelectItem>
              ))}
            </Select>
          </div>
          <div className="col-span-4 md:col-span-4 xl:col-span-6">
            <DatePicker
              size="sm"
              variant="bordered"
              label="Deadline"
              granularity="minute"
              hourCycle={24}
              value={form.deadline_at}
              onChange={(v) => setField("deadline_at", v)}
              description="Opcional. Hora local (Argentina). Internamente se guarda en UTC."
            />
          </div>
        </div>

        <div className="space-y-3 border border-default-200 rounded-md p-3">
          <p className="text-xs font-semibold text-default-500 uppercase">
            Detalle (Q&amp;A guiado)
          </p>

          <Textarea
            size="sm"
            variant="bordered"
            label="Síntoma exacto"
            isRequired
            minRows={2}
            value={form.symptom}
            onValueChange={(v) => setField("symptom", v)}
            description="Qué hace el sistema vs qué esperabas."
          />

          <Textarea
            size="sm"
            variant="bordered"
            label="Pasos para reproducir"
            isRequired
            minRows={3}
            value={form.steps_md}
            onValueChange={(v) => setField("steps_md", v)}
            description="Cómo dispararlo desde cero. Lista numerada en markdown."
          />

          <Textarea
            size="sm"
            variant="bordered"
            label="Traceback / logs"
            minRows={3}
            value={form.traceback}
            onValueChange={(v) => setField("traceback", v)}
            description="Opcional. Stacktrace completo. Se envuelve en code block automáticamente."
          />

          <Textarea
            size="sm"
            variant="bordered"
            label="Contexto / entorno"
            minRows={2}
            value={form.environment}
            onValueChange={(v) => setField("environment", v)}
            description="Opcional. Sandbox o prod, branch/versión, fecha y hora, datos relevantes."
          />
        </div>

        <div className="space-y-3 border border-default-200 rounded-md p-3">
          <p className="text-xs font-semibold text-default-500 uppercase">
            Asignación
          </p>

          <Select
            size="sm"
            variant="bordered"
            label="Modo"
            selectedKeys={new Set([form.assign_mode])}
            onSelectionChange={(keys) => {
              const k = Array.from(keys)[0] as AssignMode | undefined;
              if (k) setField("assign_mode", k);
            }}
            aria-label="Modo de asignación"
          >
            <SelectItem key="auto" textValue="Auto-route (recomendado)">
              <div className="flex flex-col">
                <span>Auto-route (recomendado)</span>
                <span className="text-xs text-default-500">
                  El MCP encuentra el team del kind apropiado.
                </span>
              </div>
            </SelectItem>
            <SelectItem key="dev" textValue="A un dev específico">
              <div className="flex flex-col">
                <span>A un dev específico</span>
                <span className="text-xs text-default-500">
                  Requiere capability assign_to_others.
                </span>
              </div>
            </SelectItem>
            <SelectItem key="team" textValue="A un team role">
              <div className="flex flex-col">
                <span>A un team role</span>
                <span className="text-xs text-default-500">
                  El bug cae al unread del team.
                </span>
              </div>
            </SelectItem>
          </Select>

          {form.assign_mode === "dev" && (
            <LocalDevAutocomplete
              value={form.assigned_dev_email}
              onChange={(email) => setField("assigned_dev_email", email)}
              label="Dev"
              placeholder="Buscar dev habilitado…"
              isRequired
            />
          )}
          {form.assign_mode === "team" && (
            <TeamRolePicker
              value={form.assigned_team_role_slug}
              onChange={(slug) => setField("assigned_team_role_slug", slug)}
            />
          )}
        </div>

        <SelectParentPlan
          value={form.related_plan_id}
          onChange={(id) => setField("related_plan_id", id)}
          label="Plan relacionado"
          description="Opcional. Plan/task previo al que este bug refiere o desbloquea."
          mineOnly={false}
          scopeType={form.scope_type || undefined}
          scopeId={form.scope_id || undefined}
        />

        <ClaudeCodeCommandPreview
          command={command}
          helpText="Pegá esto en Claude Code para crear el bug."
        />
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>Cerrar</Button>
      </footer>
    </div>
  );
}

// ---- Sub-pickers locales --------------------------------------------

function ScopePicker({
  scopeType, scopeId, onChange,
}: {
  scopeType: ScopeType | "";
  scopeId: string;
  onChange: (next: { scope_type: ScopeType | ""; scope_id: string }) => void;
}) {
  const isService = scopeType === "service";
  const isFe = scopeType === "frontend_project";

  const { data: services } = useQuery({
    queryKey: ["getListarServicesPicker"],
    queryFn: async () => (
      await mcp.get<ServiceLite[]>("/api/management/services")
    ).data,
    staleTime: 60_000,
    enabled: isService,
  });
  const { data: projects } = useQuery({
    queryKey: ["getListarFrontendProjectsPicker"],
    queryFn: async () => (
      await mcp.get<FrontendProjectLite[]>("/api/management/frontend_projects")
    ).data,
    staleTime: 60_000,
    enabled: isFe,
  });

  return (
    <div className="space-y-3">
      <Select
        size="sm"
        variant="bordered"
        label="Scope"
        isRequired
        selectedKeys={scopeType ? new Set([scopeType]) : new Set()}
        onSelectionChange={(keys) => {
          const k = Array.from(keys)[0] as ScopeType | undefined;
          if (!k) {
            onChange({ scope_type: "", scope_id: "" });
            return;
          }
          onChange({ scope_type: k, scope_id: k === "global" ? "*" : "" });
        }}
        description="Dónde vive el bug: un backend, un frontend, un flujo cross-stack, o global."
        aria-label="Scope"
      >
        <SelectItem key="service">Servicio (backend)</SelectItem>
        <SelectItem key="frontend_project">Proyecto frontend</SelectItem>
        <SelectItem key="cross">Cross-stack</SelectItem>
        <SelectItem key="global">Global</SelectItem>
      </Select>

      {isService && (
        <Select
          size="sm"
          variant="bordered"
          label="Servicio"
          isRequired
          selectedKeys={scopeId ? new Set([scopeId]) : new Set()}
          onSelectionChange={(keys) => {
            const k = Array.from(keys)[0] as string | undefined;
            onChange({ scope_type: "service", scope_id: k ?? "" });
          }}
          aria-label="Servicio"
        >
          {(services ?? []).filter(Boolean).map((s) => (
            <SelectItem key={s.slug} textValue={`${s.name} (${s.slug})`}>
              <div className="flex flex-col">
                <span className="text-sm">{s.name}</span>
                <span className="text-xs text-default-500">{s.slug}</span>
              </div>
            </SelectItem>
          ))}
        </Select>
      )}
      {isFe && (
        <Select
          size="sm"
          variant="bordered"
          label="Frontend"
          isRequired
          selectedKeys={scopeId ? new Set([scopeId]) : new Set()}
          onSelectionChange={(keys) => {
            const k = Array.from(keys)[0] as string | undefined;
            onChange({ scope_type: "frontend_project", scope_id: k ?? "" });
          }}
          aria-label="Frontend"
        >
          {(projects ?? []).filter(Boolean).map((p) => (
            <SelectItem key={p.slug} textValue={`${p.name} (${p.slug})`}>
              <div className="flex flex-col">
                <span className="text-sm">{p.name}</span>
                <span className="text-xs text-default-500">{p.slug}</span>
              </div>
            </SelectItem>
          ))}
        </Select>
      )}
      {scopeType === "cross" && (
        <Input
          size="sm"
          variant="bordered"
          label="ID cross-stack"
          isRequired
          placeholder="ej. rendiciones-payments"
          value={scopeId}
          onValueChange={(v) => onChange({ scope_type: "cross", scope_id: v })}
        />
      )}
    </div>
  );
}

function TeamRolePicker({
  value, onChange,
}: { value: string; onChange: (slug: string) => void }) {
  const { data, isLoading } = useQuery({
    queryKey: ["getListarTeamsPicker"],
    queryFn: async () => (
      await mcp.get<Team[]>("/api/management/teams")
    ).data,
    staleTime: 60_000,
  });
  const teams = (data ?? []).filter(Boolean);
  return (
    <Select
      size="sm"
      variant="bordered"
      label="Team role"
      isRequired
      isLoading={isLoading}
      selectedKeys={value ? new Set([value]) : new Set()}
      onSelectionChange={(keys) => {
        const k = Array.from(keys)[0] as string | undefined;
        onChange(k ?? "");
      }}
      aria-label="Team role"
    >
      {teams.map((t) => (
        <SelectItem key={t.slug} textValue={`${t.name} (${t.slug})`}>
          <div className="flex flex-col">
            <span className="text-sm">{t.name}</span>
            <span className="text-xs text-default-500">{t.slug}</span>
          </div>
        </SelectItem>
      ))}
    </Select>
  );
}
