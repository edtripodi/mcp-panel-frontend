import { Button } from "@heroui/button";
import { DatePicker } from "@heroui/date-picker";
import { Input, Textarea } from "@heroui/input";
import { Select, SelectItem } from "@heroui/select";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type DateValue, getLocalTimeZone } from "@internationalized/date";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import type {
  PlanLite, PlanPriority, ScopeType, Team,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { SelectAssignee } from "../../../components/SelectAssignee";
import { SelectPrioridad } from "../../../components/SelectPrioridad";
import { SelectScope } from "../../../components/SelectScope";

type AssignMode = "auto" | "dev" | "team";
type DeadlineValue = DateValue | null;

interface FormState {
  scope_type: ScopeType | "";
  scope_id: string;
  title: string;
  body_md: string;
  priority: PlanPriority;
  deadline_at: DeadlineValue;
  assign_mode: AssignMode;
  assigned_dev_email: string;
  assigned_team_role_slug: string;
}

const INITIAL_FORM: FormState = {
  scope_type: "",
  scope_id: "",
  title: "",
  body_md: "",
  priority: "med",
  deadline_at: null,
  assign_mode: "auto",
  assigned_dev_email: "",
  assigned_team_role_slug: "",
};

function deadlineToIso(v: DeadlineValue): string | null {
  if (!v) return null;
  return v.toDate(getLocalTimeZone()).toISOString();
}

function buildBody(s: FormState): Record<string, unknown> {
  const body: Record<string, unknown> = {
    scope_type: s.scope_type,
    scope_id: s.scope_id,
    title: s.title.trim(),
    body_md: s.body_md.trim(),
    priority: s.priority,
  };
  const isoDeadline = deadlineToIso(s.deadline_at);
  if (isoDeadline) body.deadline_at = isoDeadline;
  if (s.assign_mode === "dev" && s.assigned_dev_email) {
    body.assigned_dev_email = s.assigned_dev_email;
  } else if (s.assign_mode === "team" && s.assigned_team_role_slug) {
    body.assigned_team_role_slug = s.assigned_team_role_slug.trim();
  }
  return body;
}

export interface FeatureRequestCreateFormProps {
  onSuccess: (created: PlanLite) => void;
  onCancel: () => void;
}

/** Alta directa de Plan(kind='feature_request') vía
 *  `POST /api/management/feature-requests` (EndpointDoc 2044). Endpoint REST
 *  mirror — a diferencia de PlanCreateForm / PlanReportBugForm, esto NO va
 *  por /mcp/mcp (transport JSON-RPC). Mutation + invalidate queries + cierre
 *  por callback del consumidor. */
export function FeatureRequestCreateForm({
  onSuccess, onCancel,
}: FeatureRequestCreateFormProps) {
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const setField = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((prev) => ({ ...prev, [k]: v }));
  const qc = useQueryClient();

  const create = useMutation({
    mutationFn: async (s: FormState) => (
      await mcp.post<PlanLite>(
        "/api/management/feature-requests", buildBody(s),
      )
    ).data,
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ["getListarPlans"] });
      qc.invalidateQueries({ queryKey: ["getMisPlans"] });
      onSuccess(created);
    },
  });

  const canSubmit = Boolean(
    form.scope_type
    && form.scope_id
    && form.title.trim()
    && form.body_md.trim()
    && (
      form.assign_mode === "auto"
      || (form.assign_mode === "dev" && form.assigned_dev_email)
      || (form.assign_mode === "team" && form.assigned_team_role_slug)
    )
    && !create.isPending,
  );

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Crear feature request
        </h2>
        <p className="text-xs text-default-500 mt-1">
          Pedido de superficie <strong>nueva</strong> (endpoint, vista,
          capacidad). NO se auto-fixea — queda como backlog para humano/PM.
          Para defectos sobre algo existente usá <em>Reportar bug</em>.
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6">
          <div className="col-span-4 md:col-span-8 xl:col-span-12">
            <SelectScope
              scopeType={form.scope_type}
              scopeId={form.scope_id}
              onChange={(next) => setForm((p) => ({ ...p, ...next }))}
              includeNone={false}
              isRequired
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
          description="Resumen accionable. Ej.: 'Botón de exportar a Excel en la grilla de envíos'."
        />

        <Textarea
          size="sm"
          variant="bordered"
          label="Descripción (markdown)"
          isRequired
          minRows={5}
          value={form.body_md}
          onValueChange={(v) => setField("body_md", v)}
          description="Necesidad, contexto, criterios de aceptación. Soporta markdown (GFM)."
        />

        <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6">
          <div className="col-span-4 md:col-span-4 xl:col-span-6">
            <SelectPrioridad
              value={form.priority}
              onChange={(p) =>
                setField("priority", (p || "med") as PlanPriority)}
              isRequired
              description="Crítica/Alta = bloquean; Media = default; Baja = no urgente."
            />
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
              description="Opcional. Hora local (Argentina). Internamente UTC."
            />
          </div>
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
                  El pedido cae al unread del team.
                </span>
              </div>
            </SelectItem>
          </Select>

          {form.assign_mode === "dev" && (
            <SelectAssignee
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

        {create.isError && <ApiErrorMessage error={create.error} />}
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onCancel}>Cancelar</Button>
        <Button
          size="sm"
          color="primary"
          isDisabled={!canSubmit}
          isLoading={create.isPending}
          onPress={() => create.mutate(form)}
        >
          Crear feature request
        </Button>
      </footer>
    </div>
  );
}

// ---- Sub-picker local: team role (idéntico al de PlanReportBugForm). ---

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
