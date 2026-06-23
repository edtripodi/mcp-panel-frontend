import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import {
  PLAN_KIND_LABELS, PLAN_STATUS_LABELS,
} from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type { PlanLite, PlanStatus } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { STATUS_COLOR } from "../../Plans/utils/planChipColors";

interface PlansListResponse {
  items?: PlanLite[];
  results?: PlanLite[];
}

export interface SprintLinkedPlansSectionProps {
  sprintId: number;
}

export function SprintLinkedPlansSection({
  sprintId,
}: SprintLinkedPlansSectionProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["getListarPlansForSprint", sprintId],
    queryFn: async () => {
      const raw = (await mcp.get<PlansListResponse | PlanLite[]>(
        "/api/management/plans",
        { params: { sprint_id: sprintId, limit: 200 } },
      )).data;
      if (Array.isArray(raw)) return raw;
      return raw.items ?? raw.results ?? [];
    },
    enabled: sprintId > 0,
    staleTime: 60_000,
  });

  if (isLoading) return <Spinner size="sm" label="Cargando plans linkeados…" />;
  if (error) return <ApiErrorMessage error={error} />;

  const plans: PlanLite[] = (data ?? []).filter(Boolean);
  if (plans.length === 0) {
    return (
      <p className="text-default-500 text-sm">
        Aún no hay plans linkeados a este sprint.
      </p>
    );
  }

  return (
    <ul className="space-y-2">
      {plans.map((p) => (
        <li
          key={p.id}
          className="border border-default-200 rounded-md p-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            <code className="text-xs text-default-500">#{p.id}</code>
            <span className="text-sm">{p.title}</span>
            <Chip size="sm" variant="flat" color="default">
              {PLAN_KIND_LABELS[p.kind] ?? p.kind}
            </Chip>
            <Chip
              size="sm"
              variant="flat"
              color={STATUS_COLOR[p.status as PlanStatus] ?? "default"}
            >
              {PLAN_STATUS_LABELS[p.status] ?? p.status}
            </Chip>
          </div>
          <p className="text-xs text-default-500 mt-1">
            {p.scope_type}:{p.scope_id}
          </p>
        </li>
      ))}
    </ul>
  );
}
