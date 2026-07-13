import { Button } from "@heroui/button";
import { Input, Textarea } from "@heroui/input";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, MessageSquare } from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import type {
  FrontendProjectLite, IdeaCreatePayload, IdeaFull, PlanPriority,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { SelectPrioridad } from "../../../components/SelectPrioridad";
import { Selector } from "../../../components/Selector";
import { useChatPrefill } from "../../../contexts/ChatPrefillContext";
import { buildIdeaCapturePrefill } from "../utils/ideaChatPrefill";

type OriginKind = "client_ref" | "demand";
type WizardStep = 1 | 2;

interface FormState {
  fe_project_slug: string;
  title: string;
  what: string;
  who_and_goal: string;
  origin_kind: OriginKind;
  client_ref: string;
  demand: string;
  pain_today: string;
  example: string;
  commercial_urgency: string;
  screen_hint: string;
  priority: PlanPriority | "";
}

const INITIAL_FORM: FormState = {
  fe_project_slug: "",
  title: "",
  what: "",
  who_and_goal: "",
  origin_kind: "client_ref",
  client_ref: "",
  demand: "",
  pain_today: "",
  example: "",
  commercial_urgency: "",
  screen_hint: "",
  priority: "",
};

export interface IdeaCreateModalProps {
  onSuccess: (created: IdeaFull) => void;
  onCancel: () => void;
}

/** Form de intake — POST `/api/management/ideas`, dividido en 2 pasos:
 *
 *   1. Ancla (fe_project) + Núcleo (title/what/who_and_goal).
 *   2. Procedencia (client_ref | demand) + Contexto opcional (pain_today,
 *      example, urgencia, pantalla, priority).
 *
 *  Reglas duras del server (validadas también en cliente):
 *  - title/what/who_and_goal requeridos → controlados en step 1.
 *  - al menos uno de client_ref o demand → controlado en step 2.
 *  - fe_project_slug requerido → step 1. */
export function IdeaCreateModal({
  onSuccess, onCancel,
}: IdeaCreateModalProps) {
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [step, setStep] = useState<WizardStep>(1);
  const setField = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((prev) => ({ ...prev, [k]: v }));
  const qc = useQueryClient();
  const { openChatWithPrefill } = useChatPrefill();

  const create = useMutation({
    mutationFn: async (s: FormState) => {
      const body: IdeaCreatePayload = {
        fe_project_slug: s.fe_project_slug,
        title: s.title.trim(),
        what: s.what.trim(),
        who_and_goal: s.who_and_goal.trim(),
      };
      if (s.origin_kind === "client_ref" && s.client_ref.trim()) {
        body.client_ref = s.client_ref.trim();
      }
      if (s.origin_kind === "demand" && s.demand.trim()) {
        body.demand = s.demand.trim();
      }
      if (s.pain_today.trim()) body.pain_today = s.pain_today.trim();
      if (s.example.trim()) body.example = s.example.trim();
      if (s.commercial_urgency.trim()) {
        body.commercial_urgency = s.commercial_urgency.trim();
      }
      if (s.screen_hint.trim()) body.screen_hint = s.screen_hint.trim();
      if (s.priority) body.priority = s.priority;
      return (await mcp.post<IdeaFull>("/api/management/ideas", body)).data;
    },
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ["getListarIdeas"] });
      qc.invalidateQueries({ queryKey: ["getIdeasCountByStatus"] });
      onSuccess(created);
    },
  });

  const step1Valid =
    form.fe_project_slug.trim().length > 0
    && form.title.trim().length > 0
    && form.what.trim().length > 0
    && form.who_and_goal.trim().length > 0;

  const provenanceValue = form.origin_kind === "client_ref"
    ? form.client_ref : form.demand;
  const hasProvenance = provenanceValue.trim().length > 0;

  const canSubmit = step1Valid && hasProvenance && !create.isPending;

  const openChatIntake = () => {
    if (!form.fe_project_slug) return;
    openChatWithPrefill(buildIdeaCapturePrefill(form.fe_project_slug));
    onCancel();
  };

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg md:text-xl font-semibold text-foreground">
              Cargar idea
            </h2>
            <p className="text-xs text-default-500 mt-1">
              {step === 1
                ? "Elegí el FE que consume el cambio y contá el qué, para quién."
                : "Contanos la procedencia (obligatoria) y agregá contexto opcional."}
            </p>
          </div>
        </div>
        <WizardStepIndicator step={step} />
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-5">
        {step === 1 && (
          <Step1AnchorAndCore
            form={form}
            setField={setField}
          />
        )}
        {step === 2 && (
          <Step2ProvenanceAndContext
            form={form}
            setField={setField}
          />
        )}

        {create.isError && <ApiErrorMessage error={create.error} />}
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-between gap-2 flex-shrink-0">
        <div className="flex gap-2">
          {step === 1 ? (
            <Button size="sm" variant="light" onPress={onCancel}>
              Cancelar
            </Button>
          ) : (
            <Button
              size="sm"
              variant="light"
              startContent={<ArrowLeft size={14} />}
              onPress={() => setStep(1)}
              isDisabled={create.isPending}
            >
              Anterior
            </Button>
          )}
        </div>
        <div className="flex flex-wrap gap-2 justify-end">
          <Button
            size="sm"
            variant="flat"
            color="secondary"
            startContent={<MessageSquare size={16} />}
            isDisabled={!form.fe_project_slug || create.isPending}
            onPress={openChatIntake}
            title={form.fe_project_slug
              ? "Abrir el chat IA con contexto pre-cargado"
              : "Elegí primero el FrontendProject"}
          >
            Cargar con IA
          </Button>
          {step === 1 ? (
            <Button
              size="sm"
              color="primary"
              endContent={<ArrowRight size={14} />}
              isDisabled={!step1Valid}
              onPress={() => setStep(2)}
            >
              Siguiente
            </Button>
          ) : (
            <Button
              size="sm"
              color="primary"
              isDisabled={!canSubmit}
              isLoading={create.isPending}
              onPress={() => create.mutate(form)}
            >
              Guardar idea
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}

function WizardStepIndicator({ step }: { step: WizardStep }) {
  const stepConfigs = [
    { n: 1, label: "Ancla y núcleo" },
    { n: 2, label: "Procedencia y contexto" },
  ];
  return (
    <ol
      className="flex items-center gap-3"
      aria-label={`Paso ${step} de 2`}
    >
      {stepConfigs.map((s, idx) => {
        const isActive = s.n === step;
        const isDone = s.n < step;
        return (
          <li key={s.n} className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span
                aria-hidden
                className={
                  "inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-medium " + (
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : isDone
                        ? "bg-success text-success-foreground"
                        : "bg-default-200 text-default-600"
                  )
                }
              >
                {s.n}
              </span>
              <span
                className={
                  "text-xs " + (
                    isActive
                      ? "text-foreground font-medium"
                      : "text-default-500"
                  )
                }
              >
                {s.label}
              </span>
            </div>
            {idx < stepConfigs.length - 1 && (
              <span
                aria-hidden
                className="w-8 h-px bg-divider"
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

interface StepContentProps {
  form: FormState;
  setField: <K extends keyof FormState>(k: K, v: FormState[K]) => void;
}

function Step1AnchorAndCore({ form, setField }: StepContentProps) {
  return (
    <>
      <SectionHeader>Ancla</SectionHeader>
      <Selector<FrontendProjectLite>
        query={{
          key: ["getListarFrontendProjectsPicker"],
          fn: async () => (
            await mcp.get<FrontendProjectLite[]>(
              "/api/management/frontend_projects",
            )
          ).data,
          staleTime: 60_000,
        }}
        getKey={(p) => p.slug}
        getPrimary={(p) => p.name}
        getSecondary={(p) => p.slug}
        getSearchText={(p) => `${p.name} (${p.slug})`}
        value={form.fe_project_slug}
        onChange={(v) => setField("fe_project_slug", v)}
        label="Frontend project"
        isRequired
        description="Slug del FE que consume el cambio. El server usa este ancla para rutear la idea al Product/PM correcto."
        ariaLabel="Elegir FrontendProject"
      />

      <SectionHeader>Núcleo</SectionHeader>
      <Input
        size="sm"
        variant="bordered"
        label="Título"
        isRequired
        value={form.title}
        onValueChange={(v) => setField("title", v)}
        placeholder="ej. Registrar ventas desde la ficha del cliente"
        maxLength={200}
      />
      <Textarea
        size="sm"
        variant="bordered"
        label="Qué (what)"
        isRequired
        minRows={2}
        value={form.what}
        onValueChange={(v) => setField("what", v)}
        description="Qué cambio querés que se haga."
      />
      <Textarea
        size="sm"
        variant="bordered"
        label="Para quién / objetivo (who_and_goal)"
        isRequired
        minRows={2}
        value={form.who_and_goal}
        onValueChange={(v) => setField("who_and_goal", v)}
        description="Quién lo va a usar y qué logra."
      />
    </>
  );
}

function Step2ProvenanceAndContext({ form, setField }: StepContentProps) {
  return (
    <>
      <SectionHeader>Procedencia</SectionHeader>
      <div className="space-y-2">
        <p className="text-xs text-default-500">
          El server exige al menos uno de los dos. Elegí de dónde vino esta
          idea:
        </p>
        <OriginToggle
          value={form.origin_kind}
          onChange={(v) => setField("origin_kind", v)}
        />
        {form.origin_kind === "client_ref" ? (
          <Input
            size="sm"
            variant="bordered"
            label="Referencia del cliente"
            isRequired
            value={form.client_ref}
            onValueChange={(v) => setField("client_ref", v)}
            placeholder="ej. Indetec (SIT-1420)"
            description="Cliente que pidió el cambio."
          />
        ) : (
          <Input
            size="sm"
            variant="bordered"
            label="Demanda"
            isRequired
            value={form.demand}
            onValueChange={(v) => setField("demand", v)}
            placeholder="ej. 3 clientes más pidieron esto"
            description="Fuente/nota de la demanda de mercado."
          />
        )}
      </div>

      <SectionHeader>Contexto adicional (opcional)</SectionHeader>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Textarea
          size="sm"
          variant="bordered"
          label="Problema actual"
          minRows={2}
          value={form.pain_today}
          onValueChange={(v) => setField("pain_today", v)}
          description="Qué fricción vive hoy el usuario sin esta feature."
        />
        <Textarea
          size="sm"
          variant="bordered"
          label="Caso de uso concreto"
          minRows={2}
          value={form.example}
          onValueChange={(v) => setField("example", v)}
          description="Un ejemplo puntual donde este cambio ayudaría."
        />
        <Input
          size="sm"
          variant="bordered"
          label="Motivo de urgencia comercial"
          value={form.commercial_urgency}
          onValueChange={(v) => setField("commercial_urgency", v)}
          description="Por qué urge desde el negocio (cliente clave, deadline, competencia)."
        />
        <Input
          size="sm"
          variant="bordered"
          label="Pantalla / vista involucrada"
          value={form.screen_hint}
          onValueChange={(v) => setField("screen_hint", v)}
          description="Dónde viviría en el FE (ruta o nombre de pantalla). ej. /clientes/:id/ventas"
        />
      </div>
      <SelectPrioridad
        value={form.priority}
        onChange={(p) => setField("priority", p as PlanPriority | "")}
        includeNone
        noneLabel="Sin prioridad"
        description="Opcional. Ayuda a ordenar el triage de Product."
      />
    </>
  );
}

function SectionHeader({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[10px] font-semibold text-default-500 uppercase tracking-wide">
      {children}
    </p>
  );
}

function OriginToggle({
  value, onChange,
}: {
  value: OriginKind;
  onChange: (next: OriginKind) => void;
}) {
  const options: { key: OriginKind; label: string }[] = [
    { key: "client_ref", label: "Cliente" },
    { key: "demand", label: "Demanda" },
  ];
  return (
    <div
      role="tablist"
      aria-label="Origen de la idea"
      className="inline-flex border border-divider rounded-md overflow-hidden"
    >
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          role="tab"
          aria-selected={value === o.key}
          onClick={() => onChange(o.key)}
          className={
            "px-3 py-1.5 text-sm transition " + (
              value === o.key
                ? "bg-primary-100 text-primary font-medium"
                : "text-default-600 hover:bg-default-100"
            )
          }
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
