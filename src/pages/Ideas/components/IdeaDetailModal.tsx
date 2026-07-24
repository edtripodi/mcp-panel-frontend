import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import {
  CheckCircle2, ChevronRight, ExternalLink, Layers, Pencil, Trash2, Wand2,
} from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { PLAN_PRIORITY_LABELS, PLAN_STATUS_LABELS } from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type { IdeaFull, IdeaEvent, IdeaFeature } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { CopyButton } from "../../../components/CopyButton";
import { MarkdownView } from "../../../components/MarkdownView";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import type { IdeaModalView } from "../types/modalView";
import { STATUS_COLOR, STATUS_LABEL } from "../utils/ideaChipColors";

// Colores por kind de IdeaEvent. Default para kinds desconocidos.
const EVENT_KIND_COLOR: Record<
  string,
  "default" | "primary" | "secondary" | "success" | "warning" | "danger"
> = {
  created: "default",
  status_changed: "primary",
  promoted: "success",
  discarded: "danger",
  marked_duplicate: "warning",
};

// Labels friendly para IdeaEvent.kind.
const EVENT_KIND_LABEL: Record<string, string> = {
  created: "Creada",
  status_changed: "Cambio de estado",
  promoted: "Promovida",
  discarded: "Descartada",
  marked_duplicate: "Marcada duplicada",
};

function eventKindLabel(kind: string): string {
  return EVENT_KIND_LABEL[kind] ?? kind;
}

type DetailTab = "descripcion" | "eventos" | "features";

export interface IdeaDetailModalProps {
  ideaId: number;
  onClose: () => void;
  onSwitchView: (next: IdeaModalView) => void;
}

/** Modal de detalle de una idea. Layout: header con chips + tabs verticales
 *  (rail izquierda) + contenido scrolleable + footer con CTAs por status.
 *  CTAs de triage gated con `has('manage_ideas', <fe_project_slug de la idea>)`
 *  — la capability se otorga por FrontendProject, no globalmente. */
export function IdeaDetailModal({
  ideaId, onClose, onSwitchView,
}: IdeaDetailModalProps) {
  const { has } = useWorkspace();
  const navigate = useNavigate();

  const { data, isLoading, error } = useQuery({
    queryKey: ["getIdeaDetalle", ideaId],
    queryFn: async () => (
      await mcp.get<IdeaFull>(`/api/management/ideas/${ideaId}`)
    ).data,
  });

  const canManage = data
    ? has("manage_ideas", { type: "frontend_project", id: data.fe_project_slug })
    : false;

  const [tab, setTab] = useState<DetailTab>("descripcion");

  if (isLoading) {
    return (
      <div className="p-6">
        <Spinner size="sm" label="Cargando idea…" />
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="p-6">
        <ApiErrorMessage
          error={error ?? new Error("La idea no existe o no tenés acceso.")}
        />
      </div>
    );
  }

  const isPromoted = data.status === "promoted";
  const isClosed =
    data.status === "discarded" || data.status === "duplicate";

  const tabs: { key: DetailTab; label: string; badge?: number }[] = [
    { key: "descripcion", label: "Descripción" },
    { key: "eventos", label: "Eventos", badge: data.events.length },
    ...(isPromoted
      ? [{ key: "features" as DetailTab, label: "Features", badge: data.features.length }]
      : []),
  ];

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <IdeaDetailHeader idea={data} />

      <nav
        role="tablist"
        aria-label="Secciones de la idea"
        className="flex flex-wrap gap-1 border-b border-divider px-4 md:px-6 flex-shrink-0"
      >
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={
              "min-h-11 px-3 text-sm transition border-b-2 inline-flex items-center gap-2 " + (
                tab === t.key
                  ? "border-primary text-primary font-medium"
                  : "border-transparent text-default-500 hover:text-foreground"
              )
            }
          >
            {t.label}
            {t.badge != null && t.badge > 0 && (
              <span className="text-xs text-default-400 tabular-nums">
                {t.badge}
              </span>
            )}
          </button>
        ))}
      </nav>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6">
        <div className="min-h-full">
          {tab === "descripcion" && <DescriptionPanel idea={data} />}
          {tab === "eventos" && <EventsPanel idea={data} />}
          {tab === "features" && isPromoted && (
            <FeaturesPanel idea={data} onNavigate={navigate} />
          )}
        </div>
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        {(data.status === "raw" || data.status === "triaging") && (
          <>
            <AppTooltip
              variant="action"
              title="Requiere la capability manage_ideas (Product) o ser autor"
              isDisabled={canManage}
            >
              <Button
                size="sm"
                variant="flat"
                startContent={<Pencil size={16} />}
                isDisabled={!canManage}
                onPress={() => onSwitchView({ kind: "edit", ideaId })}
              >
                Editar
              </Button>
            </AppTooltip>
            <AppTooltip
              variant="action"
              title="Requiere la capability manage_ideas (Product)"
              isDisabled={canManage}
            >
              <Button
                size="sm"
                color="primary"
                variant="flat"
                startContent={<Wand2 size={16} />}
                isDisabled={!canManage}
                onPress={() => onSwitchView({ kind: "promote", ideaId })}
              >
                Promover
              </Button>
            </AppTooltip>
            <AppTooltip
              variant="action"
              title="Requiere la capability manage_ideas (Product)"
              isDisabled={canManage}
            >
              <Button
                size="sm"
                color="warning"
                variant="flat"
                startContent={<Layers size={16} />}
                isDisabled={!canManage}
                onPress={() => onSwitchView({ kind: "duplicate", ideaId })}
              >
                Marcar duplicada
              </Button>
            </AppTooltip>
            <AppTooltip
              variant="action"
              title="Requiere la capability manage_ideas (Product)"
              isDisabled={canManage}
            >
              <Button
                size="sm"
                color="danger"
                variant="flat"
                startContent={<Trash2 size={16} />}
                isDisabled={!canManage}
                onPress={() => onSwitchView({ kind: "discard", ideaId })}
              >
                Descartar
              </Button>
            </AppTooltip>
          </>
        )}
        {isPromoted && (
          <Button
            size="sm"
            color="success"
            variant="flat"
            startContent={<CheckCircle2 size={16} />}
            onPress={() => {
              onClose();
              navigate(
                `/plans?fe_project_slug=${encodeURIComponent(data.fe_project_slug)}`,
              );
            }}
          >
            Ver planes generados
          </Button>
        )}
        {isClosed && data.duplicate_of_id && (
          <Button
            size="sm"
            variant="flat"
            startContent={<ExternalLink size={16} />}
            onPress={() =>
              onSwitchView({ kind: "detail", ideaId: data.duplicate_of_id! })
            }
          >
            Ver idea canónica #{data.duplicate_of_id}
          </Button>
        )}
        <Button size="sm" variant="light" onPress={onClose}>
          Cerrar
        </Button>
      </footer>
    </div>
  );
}

function IdeaDetailHeader({ idea }: { idea: IdeaFull }) {
  const provenance = idea.client_ref
    ? `Cliente: ${idea.client_ref}`
    : idea.demand
      ? `Demanda: ${idea.demand}`
      : null;
  return (
    <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0 space-y-2">
      <div className="flex items-center gap-2 flex-wrap">
        <code className="text-xs text-default-600">#{idea.id}</code>
        <Chip size="sm" variant="flat" color={STATUS_COLOR[idea.status]}>
          {STATUS_LABEL[idea.status]}
        </Chip>
        {idea.priority && (
          <Chip size="sm" variant="flat">
            {PLAN_PRIORITY_LABELS[idea.priority]}
          </Chip>
        )}
        <code className="text-xs text-default-500">{idea.fe_project_slug}</code>
        {idea.owner_team_role_slug && (
          <span className="text-xs text-default-500">
            · {idea.owner_team_role_slug}
          </span>
        )}
      </div>
      <h2 className="text-lg md:text-xl font-semibold text-foreground">
        {idea.title}
      </h2>
      {provenance && (
        <p className="text-xs text-default-500">{provenance}</p>
      )}
    </header>
  );
}

function DescriptionPanel({ idea }: { idea: IdeaFull }) {
  const body = buildDescriptionMarkdown(idea);
  const hasBody = body.trim() !== "";
  if (!hasBody) {
    return (
      <p className="text-default-500">
        Esta idea no tiene descripción cargada todavía.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <CopyButton
          text={body}
          label="Copiar descripción"
          tooltip="Copiar la descripción de la idea al portapapeles"
        />
      </div>
      <MarkdownView source={body} />
    </div>
  );
}

/** Consolida los campos del intake en un markdown legible. El mismo shape se
 *  reusa para copy-to-clipboard, así lo que ve el usuario en pantalla es lo
 *  mismo que llega al portapapeles. */
function buildDescriptionMarkdown(idea: IdeaFull): string {
  const parts: string[] = [];
  parts.push(`# ${idea.title}`);
  if (idea.what) parts.push(`## Detalle\n\n${idea.what}`);
  if (idea.who_and_goal) parts.push(`## Quién / objetivo\n\n${idea.who_and_goal}`);
  if (idea.pain_today) parts.push(`## Problema actual\n\n${idea.pain_today}`);
  if (idea.example) parts.push(`## Caso de uso concreto\n\n${idea.example}`);
  if (idea.commercial_urgency) {
    parts.push(`## Motivo de urgencia comercial\n\n${idea.commercial_urgency}`);
  }
  if (idea.screen_hint) {
    parts.push(`## Pantalla / vista involucrada\n\n${idea.screen_hint}`);
  }
  if (idea.client_ref) parts.push(`## Referencia cliente\n\n${idea.client_ref}`);
  if (idea.demand) parts.push(`## Demanda\n\n${idea.demand}`);
  const meta: string[] = [];
  if (idea.created_at) meta.push(`Creada: ${formatDateTime(idea.created_at)}`);
  if (idea.updated_at) meta.push(`Actualizada: ${formatDateTime(idea.updated_at)}`);
  meta.push(
    `Autor: ${idea.submitted_by?.name ?? `dev #${idea.submitted_by_dev_id}`}`,
  );
  if (meta.length > 0) parts.push(meta.map((l) => `- ${l}`).join("\n"));
  return parts.join("\n\n");
}

function EventsPanel({ idea }: { idea: IdeaFull }) {
  const events = idea.events ?? [];
  if (events.length === 0) {
    return (
      <p className="text-default-500">
        Esta idea no tiene eventos registrados.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <CopyButton
          text={buildEventsText(events)}
          label="Copiar eventos"
          tooltip="Copiar el timeline de eventos de la idea"
        />
      </div>
      <ol className="space-y-3">
        {events.map((ev, idx) => {
          const color = EVENT_KIND_COLOR[ev.kind] ?? "default";
          return (
            <li
              key={ev.id ?? `${ev.kind}-${idx}`}
              className="border-l-2 border-default-200 pl-4 py-1"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Chip size="sm" variant="flat" color={color}>
                  {eventKindLabel(ev.kind)}
                </Chip>
                {ev.created_at && (
                  <span className="text-xs text-default-500">
                    {formatDateTime(ev.created_at)}
                  </span>
                )}
                {ev.actor && (
                  <span className="text-xs text-default-700">
                    · {ev.actor.name}
                  </span>
                )}
              </div>
              {ev.payload_json
                && Object.keys(ev.payload_json).length > 0 && (
                <pre className="mt-1 text-[11px] bg-default-100 rounded p-2 overflow-x-auto">
                  {JSON.stringify(ev.payload_json, null, 2)}
                </pre>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function buildEventsText(events: IdeaEvent[]): string {
  return events.map((e) => {
    const kindLabel = eventKindLabel(e.kind);
    const date = e.created_at ? formatDateTime(e.created_at) : "?";
    const actor = e.actor?.name;
    let head = `- [${date}] ${kindLabel}`;
    if (actor) head += ` · ${actor}`;
    const payloadStr = e.payload_json
      && Object.keys(e.payload_json).length > 0
      ? "\n  " + JSON.stringify(e.payload_json, null, 2).split("\n").join("\n  ")
      : "";
    return head + payloadStr;
  }).join("\n");
}

function FeaturesPanel({
  idea, onNavigate,
}: {
  idea: IdeaFull;
  onNavigate: (path: string) => void;
}) {
  const items = (idea.features ?? []).filter(Boolean);
  if (items.length === 0) {
    return (
      <p className="text-default-500">
        Esta idea fue promovida pero todavía no tiene features materializadas.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <CopyButton
          text={buildFeaturesText(items)}
          label="Copiar features"
          tooltip="Copiar la lista de features promovidas"
        />
      </div>
      <ul className="space-y-2">
        {items.map((f) => (
          <li
            key={f.id}
            className="border border-default-200 rounded-md p-3 flex items-start gap-3"
          >
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <code className="text-xs text-default-500">#{f.id}</code>
                <Chip size="sm" variant="flat">
                  {f.scope_type === "service" ? "BE" : "FE"} · {f.scope_id}
                </Chip>
                {f.status && (
                  <Chip size="sm" variant="flat">
                    {PLAN_STATUS_LABELS[f.status] ?? f.status}
                  </Chip>
                )}
              </div>
              {f.title && <p className="text-sm">{f.title}</p>}
              {f.acceptance_criteria && f.acceptance_criteria.length > 0 && (
                <ul className="text-xs text-default-500 list-disc list-inside mt-1 space-y-0.5">
                  {f.acceptance_criteria.map((ac, i) => (
                    <li key={i}>{ac}</li>
                  ))}
                </ul>
              )}
            </div>
            <Button
              isIconOnly
              size="sm"
              radius="full"
              variant="light"
              aria-label="Abrir plan generado"
              onPress={() => onNavigate(`/plans?id=${f.id}`)}
            >
              <ChevronRight size={16} />
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function buildFeaturesText(items: IdeaFeature[]): string {
  return items.map((f) => {
    const chips = [
      f.scope_type === "service" ? "BE" : "FE",
      f.scope_id,
    ];
    if (f.status) chips.push(PLAN_STATUS_LABELS[f.status] ?? f.status);
    const head = `- #${f.id} [${chips.join(" · ")}] ${f.title ?? "(sin título)"}`;
    const ac = f.acceptance_criteria && f.acceptance_criteria.length > 0
      ? "\n  " + f.acceptance_criteria.map((c) => `• ${c}`).join("\n  ")
      : "";
    return head + ac;
  }).join("\n");
}
