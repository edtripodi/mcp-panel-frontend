import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { mcp } from "../../../../api/managementClient";
import type { LocalDev, PlanEvent } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { MarkdownView } from "../../../../components/MarkdownView";
import { formatDateTime } from "../../utils/formatDateTime";

// Mapeo de PlanEvent.kind → color del chip. Default si no está en el set.
const EVENT_KIND_COLOR: Record<
  string,
  "default" | "primary" | "secondary" | "success" | "warning" | "danger"
> = {
  created: "default",
  viewed: "default",
  assigned: "secondary",
  started_work: "primary",
  claimed: "primary",
  derivated: "secondary",
  priority_changed: "warning",
  deadline_changed: "warning",
  comment: "default",
  status_changed: "primary",
  fixed: "success",
  reopened: "warning",
  triage_ai: "secondary",
  // Auto-fix bot pipeline kinds
  fix_job_queued: "default",
  autofix_claimed: "secondary",
  answered: "warning",
  need_human: "danger",
  ready_review: "warning",
};

export interface PlanEventsTabProps {
  planId: number;
}

export function PlanEventsTab({ planId }: PlanEventsTabProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["getListarPlanEvents", planId],
    queryFn: async () => (
      await mcp.get<PlanEvent[]>(`/api/management/plans/${planId}/events`)
    ).data,
  });

  // Resolvemos actor_dev_id / target_dev_id → nombre. Compartido con la tabla.
  const { data: devsList } = useQuery({
    queryKey: ["getListarDevsResolver"],
    queryFn: async () => (
      await mcp.get<LocalDev[]>("/api/management/devs")
    ).data,
    staleTime: 5 * 60 * 1000,
  });
  const devsById = useMemo(() => {
    const map = new Map<number, LocalDev>();
    for (const d of devsList ?? []) {
      if (d) map.set(d.id, d);
    }
    return map;
  }, [devsList]);

  if (isLoading) return <Spinner size="sm" label="Cargando eventos…" />;
  if (error) return <ApiErrorMessage error={error} />;

  const events = (data ?? []).filter(Boolean);
  if (events.length === 0) {
    return (
      <p className="text-default-500">
        Este plan no tiene eventos registrados.
      </p>
    );
  }

  return (
    <ol className="space-y-3">
      {events.map((e) => {
        const actor = e.actor_dev_id != null
          ? devsById.get(e.actor_dev_id)
          : undefined;
        const target = e.target_dev_id != null
          ? devsById.get(e.target_dev_id)
          : undefined;
        const color = EVENT_KIND_COLOR[e.kind] ?? "default";
        return (
          <li
            key={e.id}
            className="border-l-2 border-default-200 pl-4 py-1"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Chip size="sm" variant="flat" color={color}>
                {e.kind}
              </Chip>
              <span className="text-xs text-default-500">
                {formatDateTime(e.created_at)}
              </span>
              {actor?.name && (
                <span className="text-xs text-default-700">· {actor.name}</span>
              )}
              {target?.name && target.id !== actor?.id && (
                <span className="text-xs text-default-500">
                  → {target.name}
                </span>
              )}
            </div>
            {e.payload_json && Object.keys(e.payload_json).length > 0 && (
              <EventPayload kind={e.kind} payload={e.payload_json} />
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Renderiza el payload_json de un evento según su kind. Kinds del bot
 *  auto-fix tienen rendering enriquecido (respuesta/razón legible);
 *  el resto cae a un JSON dump. */
function EventPayload({
  kind, payload,
}: { kind: string; payload: Record<string, unknown> }) {
  // answered: el bot investigó y decidió no aplicar fix. response_md tiene
  // la explicación narrativa.
  if (kind === "answered" && typeof payload.response_md === "string") {
    return (
      <div className="bg-default-50 rounded p-3 mt-2 space-y-1">
        <p className="text-xs font-semibold text-default-500 uppercase">
          Respuesta del bot
        </p>
        <MarkdownView source={payload.response_md} />
      </div>
    );
  }
  // need_human: el bot se trabó. reason explica por qué.
  if (kind === "need_human" && typeof payload.reason === "string") {
    return (
      <div className="bg-danger-50 border border-danger-200 rounded p-3 mt-2 space-y-1">
        <p className="text-xs font-semibold text-danger-700 uppercase">
          Por qué se trabó
        </p>
        <p className="text-sm text-default-700 whitespace-pre-wrap">
          {payload.reason}
        </p>
      </div>
    );
  }
  // ready_review: el bot dejó el cambio listo. branch/commit informativos.
  if (kind === "ready_review") {
    const branch = typeof payload.branch === "string" ? payload.branch : null;
    const commit = typeof payload.commit === "string"
      ? payload.commit : null;
    return (
      <div className="bg-warning-50 border border-warning-200 rounded p-3 mt-2 space-y-1">
        <p className="text-xs font-semibold text-warning-700 uppercase">
          Listo para mergear
        </p>
        {branch && (
          <p className="text-xs">
            <span className="text-default-500">Branch:</span>{" "}
            <code>{branch}</code>
          </p>
        )}
        {commit && (
          <p className="text-xs">
            <span className="text-default-500">Commit:</span>{" "}
            <code>{commit.slice(0, 12)}</code>
          </p>
        )}
      </div>
    );
  }
  // Default: JSON dump.
  return (
    <pre className="text-xs bg-default-50 text-default-700 p-2 rounded mt-2 overflow-x-auto">
      {JSON.stringify(payload, null, 2)}
    </pre>
  );
}
