import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { mcp } from "../../../api/managementClient";
import type { SprintEvent } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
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
  const { data, isLoading, error } = useQuery({
    queryKey: ["getSprintEvents", sprintId],
    queryFn: async () => (
      await mcp.get<SprintEvent[]>(
        `/api/management/sprints/${sprintId}/events`,
      )
    ).data,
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
    <ul className="space-y-2">
      {events.map((e) => (
        <li
          key={e.id}
          className="border border-default-200 rounded-md p-3 space-y-1"
        >
          <div className="flex flex-wrap items-center gap-2">
            <Chip size="sm" variant="flat" color={kindColor(e.kind)}>
              {kindLabel(e.kind)}
            </Chip>
            <span className="text-xs text-default-500">
              {formatDateTime(e.created_at)}
            </span>
            {e.actor && (
              <span className="text-xs text-default-500">
                · por {e.actor.name ?? e.actor.email}
              </span>
            )}
          </div>
          {e.payload_json != null && (
            <pre className="bg-default-100 rounded-md p-2 text-xs overflow-x-auto whitespace-pre">
              {JSON.stringify(e.payload_json, null, 2)}
            </pre>
          )}
        </li>
      ))}
    </ul>
  );
}
