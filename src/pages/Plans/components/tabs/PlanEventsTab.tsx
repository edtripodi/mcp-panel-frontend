import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { mcp } from "../../../../api/managementClient";
import type { LocalDev, PlanEvent } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { PlanEventPayload } from "../../../../components/PlanEventPayload";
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
              <PlanEventPayload kind={e.kind} payload={e.payload_json} />
            )}
          </li>
        );
      })}
    </ol>
  );
}
