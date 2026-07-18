import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, ClipboardList } from "lucide-react";
import { Link } from "react-router-dom";
import {
  PLAN_KIND_LABELS,
  PLAN_STATUS_LABELS,
} from "../../../../api/labels";
import { mcp } from "../../../../api/managementClient";
import type { PlanKind, PlanLite, PlanStatus } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";

interface PagedPlans {
  items?: PlanLite[];
  total?: number;
}

export function MyPlansRecentCard() {
  const plansQ = useQuery({
    queryKey: ["profile-recent-plans"],
    queryFn: async () => {
      const raw = await mcp.get<PagedPlans | PlanLite[]>(
        "/api/management/plans",
        {
          params: {
            mine_only: true,
            page: 1,
            page_size: 10,
          },
        },
      );
      const data: unknown = raw.data;
      if (Array.isArray(data)) return data as PlanLite[];
      return (data as PagedPlans)?.items ?? [];
    },
    staleTime: 30_000,
  });

  const plans = plansQ.data ?? [];

  return (
    <Card shadow="sm" className="flex flex-col min-h-[300px] xl:min-h-0 h-full">
      <CardHeader className="flex flex-col items-start gap-1 flex-shrink-0">
        <div className="flex items-center gap-2 w-full">
          <ClipboardList size={16} className="text-default-500" />
          <h2 className="text-base font-semibold text-foreground">
            Mis planes recientes
          </h2>
          <Link
            to="/plans?mine=1"
            className="ml-auto inline-flex items-center gap-1 text-xs text-primary hover:underline"
          >
            Ver todos <ArrowUpRight size={12} />
          </Link>
        </div>
        <p className="text-xs text-default-500">
          Últimos 10 planes/tasks/bugs asignados a vos.
        </p>
      </CardHeader>
      <CardBody className="gap-2 flex-1 min-h-0 overflow-y-auto">
        {plansQ.isLoading && (
          <div className="flex items-center gap-2 text-default-500">
            <Spinner size="sm" />
            <span className="text-sm">Cargando planes…</span>
          </div>
        )}
        {plansQ.error && <ApiErrorMessage error={plansQ.error} />}
        {!plansQ.isLoading && plans.length === 0 && (
          <p className="text-sm text-default-500">
            No tenés planes asignados. Todo tuyo.
          </p>
        )}
        <ul className="flex flex-col gap-2">
          {plans.map((p) => (
            <PlanRow key={p.id} plan={p} />
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}

function PlanRow({ plan }: { plan: PlanLite }) {
  const kindLabel =
    PLAN_KIND_LABELS[plan.kind as PlanKind] ?? String(plan.kind);
  const statusLabel =
    PLAN_STATUS_LABELS[plan.status as PlanStatus] ?? String(plan.status);
  return (
    <li className="rounded-md border border-divider p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Link
            to={`/plans?id=${plan.id}`}
            className="text-sm text-primary hover:underline truncate block"
          >
            #{plan.id} · {plan.title}
          </Link>
          <p className="text-xs text-default-500 truncate">
            {plan.scope_type}: {plan.scope_id}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Chip size="sm" variant="flat">
            {kindLabel}
          </Chip>
          <Chip size="sm" color={statusColor(plan.status)} variant="flat">
            {statusLabel}
          </Chip>
        </div>
      </div>
    </li>
  );
}

function statusColor(
  s: PlanStatus | string,
): "success" | "warning" | "danger" | "primary" | "default" {
  switch (s) {
    case "done":
    case "fixed":
    case "answered":
      return "success";
    case "in_progress":
    case "ready_review":
    case "awaiting_merge":
      return "primary";
    case "need_human":
    case "triaging":
      return "warning";
    case "cancelled":
      return "danger";
    default:
      return "default";
  }
}
