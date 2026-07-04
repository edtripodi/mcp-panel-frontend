import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { planEventKindLabel } from "../../../../api/labels";
import { mcp } from "../../../../api/managementClient";
import type { LocalDev, PlanEvent } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { CopyButton } from "../../../../components/CopyButton";
import { DevName, resolveDevLabel } from "../../../../components/DevName";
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
  reclassified: "secondary",
  reclassify: "secondary",
  kind_changed: "secondary",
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
    <div className="space-y-3">
      <div className="flex justify-end">
        <CopyButton
          text={buildEventsText(events, devsById)}
          label="Copiar eventos"
          tooltip="Copiar el timeline de eventos del plan"
        />
      </div>
      <ol className="space-y-3">
        {events.map((e) => {
          const color = EVENT_KIND_COLOR[e.kind] ?? "default";
          const hasTarget = e.target_dev_id != null
            && e.target_dev_id !== e.actor_dev_id;
          return (
            <li
              key={e.id}
              className="border-l-2 border-default-200 pl-4 py-1"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Chip size="sm" variant="flat" color={color}>
                  {planEventKindLabel(e.kind)}
                </Chip>
                <span className="text-xs text-default-500">
                  {formatDateTime(e.created_at)}
                </span>
                {e.actor_dev_id != null && (
                  <span className="text-xs text-default-700">
                    ·{" "}
                    <DevName devId={e.actor_dev_id} devsById={devsById} />
                  </span>
                )}
                {hasTarget && (
                  <span className="text-xs text-default-500">
                    →{" "}
                    <DevName devId={e.target_dev_id} devsById={devsById} />
                  </span>
                )}
              </div>
              <PlanEventPayload kind={e.kind} payload={e.payload_json} />
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function buildEventsText(
  events: PlanEvent[],
  devsById: Map<number, LocalDev>,
): string {
  return events.map((e) => {
    const kindLabel = planEventKindLabel(e.kind);
    const date = formatDateTime(e.created_at);
    const actor = e.actor_dev_id != null
      ? resolveDevLabel({ devId: e.actor_dev_id, devsById }).label
      : null;
    const target = e.target_dev_id != null
      && e.target_dev_id !== e.actor_dev_id
      ? resolveDevLabel({ devId: e.target_dev_id, devsById }).label
      : null;
    let head = `- [${date}] ${kindLabel}`;
    if (actor) head += ` · ${actor}`;
    if (target) head += ` → ${target}`;
    const payloadStr = e.payload_json
      && Object.keys(e.payload_json).length > 0
      ? "\n  " + JSON.stringify(e.payload_json, null, 2).split("\n").join("\n  ")
      : "";
    return head + payloadStr;
  }).join("\n");
}
