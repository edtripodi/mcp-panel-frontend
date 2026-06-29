import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { mcp } from "../../../api/managementClient";
import type { SprintEvent } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { FriendlyPayloadTable } from "../../../components/FriendlyPayloadTable";
import { MarkdownView } from "../../../components/MarkdownView";
import { formatDateTime } from "../../Plans/utils/formatDateTime";

export interface SprintEventsSectionProps {
  sprintId: number;
}

const KIND_LABELS: Record<string, string> = {
  created: "Creado",
  updated: "Editado",
  closed: "Cerrado",
  cancelled: "Cancelado",
  plan_linked: "Plan linkeado",
  plan_unlinked: "Plan deslinkeado",
  comment: "Comentario",
};

function kindLabel(kind: string): string {
  return KIND_LABELS[kind] ?? kind;
}

function kindColor(
  kind: string,
): "default" | "success" | "warning" | "danger" | "primary" {
  if (kind === "created" || kind === "plan_linked") return "success";
  if (kind === "updated") return "warning";
  if (kind === "closed") return "default";
  if (kind === "cancelled" || kind === "plan_unlinked") return "danger";
  return "default";
}

export function SprintEventsSection({ sprintId }: SprintEventsSectionProps) {
  // El endpoint puede devolver array directo o wrapper `{items, ...}`
  // (mismo patrón que /audit y /plans). Normalizamos.
  const { data, isLoading, error } = useQuery({
    queryKey: ["getSprintEvents", sprintId],
    queryFn: async () => {
      const raw = (await mcp.get<
        SprintEvent[] | { items?: SprintEvent[]; results?: SprintEvent[] }
      >(`/api/management/sprints/${sprintId}/events`)).data;
      if (Array.isArray(raw)) return raw;
      return raw?.items ?? raw?.results ?? [];
    },
    enabled: sprintId > 0,
  });

  if (isLoading) return <Spinner size="sm" label="Cargando events…" />;
  if (error) return <ApiErrorMessage error={error} />;

  const events: SprintEvent[] = (data ?? []).filter(Boolean);
  if (events.length === 0) {
    return (
      <p className="text-default-500 text-sm">
        Sin events registrados para este sprint.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-default-200">
      {events.map((e) => (
        <li key={e.id} className="py-2 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Chip size="sm" variant="flat" color={kindColor(e.kind)}>
              {kindLabel(e.kind)}
            </Chip>
            <span className="text-xs text-default-500">
              {formatDateTime(e.created_at)}
            </span>
            {e.actor && (
              <span className="text-xs text-default-500">
                · {e.actor.name ?? e.actor.email}
              </span>
            )}
          </div>
          <SprintEventPayload kind={e.kind} payload={e.payload_json} />
        </li>
      ))}
    </ul>
  );
}

interface SprintEventPayloadProps {
  kind: string;
  payload: unknown;
}

/** Render amigable del payload de un SprintEvent. Renders dedicados para los
 *  kinds documentados (closed/cancelled/comment/plan_linked/plan_unlinked) y
 *  fallback genérico humanizado para todo lo demás. Nunca JSON crudo. */
function SprintEventPayload({ kind, payload }: SprintEventPayloadProps) {
  if (payload == null || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }
  const obj = payload as Record<string, unknown>;

  if (kind === "closed") {
    const reason = asString(obj.closed_reason_md) ?? asString(obj.reason);
    if (!reason) return null;
    return (
      <div className="bg-default-50 rounded p-3 mt-1">
        <p className="text-xs font-semibold text-default-500 uppercase mb-1">
          Motivo de cierre
        </p>
        <MarkdownView source={reason} />
      </div>
    );
  }

  if (kind === "cancelled") {
    const reason = asString(obj.closed_reason_md) ?? asString(obj.reason);
    if (!reason) return null;
    return (
      <div className="bg-warning-50 border border-warning-200 rounded p-3 mt-1 space-y-1">
        <p className="text-xs font-semibold text-warning-700 uppercase">
          Motivo
        </p>
        <p className="text-sm text-default-700 whitespace-pre-wrap">{reason}</p>
      </div>
    );
  }

  if (kind === "comment") {
    const body = asString(obj.body_md) ?? asString(obj.body);
    if (!body) return null;
    return (
      <div className="bg-default-50 rounded p-3 mt-1">
        <MarkdownView source={body} />
      </div>
    );
  }

  if (kind === "plan_linked" || kind === "plan_unlinked") {
    const planId = typeof obj.plan_id === "number" ? obj.plan_id : null;
    const title = asString(obj.plan_title);
    if (planId == null && !title) return null;
    return (
      <p className="text-xs text-default-600 mt-1">
        {planId != null && <code className="text-default-500">plan #{planId}</code>}
        {planId != null && title && " · "}
        {title && <span className="text-default-700">{title}</span>}
      </p>
    );
  }

  return <FriendlyPayloadTable payload={obj} />;
}

function asString(v: unknown): string | null {
  return typeof v === "string" && v.length > 0 ? v : null;
}
