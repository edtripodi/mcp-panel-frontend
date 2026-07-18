import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, ClipboardList } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import {
  PLAN_KIND_LABELS, PLAN_STATUS_LABELS,
} from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type {
  PlanKind, PlanLite, PlanStatus,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { normalizePlansResponse } from "../../Plans/utils/normalizePlansResponse";
import { ymdToIsoSince, ymdToIsoUntil } from "../utils/dateRange";

const PAGE_SIZE = 50;

const KIND_CHIP_COLOR: Record<
  PlanKind,
  "primary" | "danger" | "success" | "warning" | "default"
> = {
  plan: "primary",
  task: "default",
  bug: "danger",
  feature_request: "success",
  directive: "warning",
};

const STATUS_CHIP_COLOR: Record<
  string,
  "primary" | "danger" | "success" | "warning" | "default" | "secondary"
> = {
  in_progress: "primary",
  ready_review: "primary",
  need_human: "warning",
  triaging: "warning",
  open: "default",
  draft: "default",
  done: "success",
  fixed: "success",
  answered: "success",
  cancelled: "danger",
};

const PRIORITY_COLOR: Record<string, string> = {
  critical: "bg-danger",
  high: "bg-warning",
  med: "bg-primary",
  low: "bg-default-300",
};

export interface OngoingPlansListCardProps {
  /** YYYY-MM-DD desde (inclusive). "" = sin filtro created_since. */
  desde: string;
  /** YYYY-MM-DD hasta (inclusive). "" = sin filtro created_until. */
  hasta: string;
}

/** Lista compacta de items cross-equipo (planes + tareas + bugs + FRs +
 *  directivas mezclados) creados dentro del período. Incluye finalizados
 *  — el status chip identifica cada estado. Es la "lista del gráfico". */
export function OngoingPlansListCard({
  desde, hasta,
}: OngoingPlansListCardProps) {
  const createdSince = useMemo(() => ymdToIsoSince(desde), [desde]);
  const createdUntil = useMemo(() => ymdToIsoUntil(hasta), [hasta]);

  const q = useQuery({
    queryKey: [
      "home-ongoing-plans-list", createdSince, createdUntil,
    ],
    queryFn: async () => {
      const params: Record<string, string | number> = {
        page: 1,
        page_size: PAGE_SIZE,
      };
      if (createdSince) params.created_since = createdSince;
      if (createdUntil) params.created_until = createdUntil;
      const raw = (
        await mcp.get("/api/management/plans", { params })
      ).data;
      return normalizePlansResponse(raw);
    },
    staleTime: 60_000,
  });

  const items = q.data?.items ?? [];
  const shownTotal = q.data?.total ?? items.length;

  return (
    <Card shadow="sm" className="flex flex-col h-full min-h-0">
      <CardHeader className="flex flex-col items-start gap-1 flex-shrink-0 pb-2">
        <div className="flex items-center gap-2 w-full">
          <ClipboardList size={16} className="text-default-500" />
          <h2 className="text-base font-semibold text-foreground">
            Trabajo en curso
          </h2>
          <Chip size="sm" variant="flat" className="ml-1">
            {items.length} / {shownTotal}
          </Chip>
          <Link
            to="/plans"
            className="ml-auto inline-flex items-center gap-1 text-xs text-primary hover:underline"
          >
            Ver todo <ArrowUpRight size={12} />
          </Link>
        </div>
        <p className="text-xs text-default-500">
          Planes, tareas, bugs, feature requests y directivas abiertos.
        </p>
      </CardHeader>
      <CardBody className="gap-1 flex-1 min-h-0 overflow-y-auto pt-0">
        {q.isLoading && (
          <div className="flex items-center gap-2 text-default-500">
            <Spinner size="sm" />
            <span className="text-sm">Cargando planes…</span>
          </div>
        )}
        {q.error && <ApiErrorMessage error={q.error} />}
        {!q.isLoading && !q.error && items.length === 0 && (
          <p className="text-sm text-default-500">
            Sin items abiertos.
          </p>
        )}
        <ul className="flex flex-col gap-1">
          {items.map((p) => <PlanRow key={p.id} plan={p} />)}
        </ul>
      </CardBody>
    </Card>
  );
}

function PlanRow({ plan }: { plan: PlanLite }) {
  const kindLabel = PLAN_KIND_LABELS[plan.kind] ?? plan.kind;
  const statusLabel =
    PLAN_STATUS_LABELS[plan.status as PlanStatus] ?? plan.status;
  const kindColor = KIND_CHIP_COLOR[plan.kind] ?? "default";
  const statusColor = STATUS_CHIP_COLOR[plan.status] ?? "default";
  const priorityClass = plan.priority
    ? PRIORITY_COLOR[plan.priority] ?? "bg-default-300"
    : "bg-default-200";

  return (
    <li>
      <Link
        to={`/plans?id=${plan.id}`}
        className="flex items-center gap-1.5 rounded px-1.5 py-1 hover:bg-default-100 group"
      >
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${priorityClass}`}
          aria-label={plan.priority ? `Prioridad ${plan.priority}` : "Sin prioridad"}
          title={plan.priority ? `Prioridad ${plan.priority}` : "Sin prioridad"}
        />
        <Chip
          size="sm"
          variant="flat"
          color={kindColor}
          className="h-4 shrink-0"
        >
          {kindLabel}
        </Chip>
        <span className="text-[11px] text-default-400 tabular-nums shrink-0">
          #{plan.id}
        </span>
        <span className="text-xs text-foreground truncate group-hover:text-primary">
          {plan.title}
        </span>
        <Chip
          size="sm"
          variant="flat"
          color={statusColor}
          className="h-4 shrink-0 ml-auto"
        >
          {statusLabel}
        </Chip>
      </Link>
    </li>
  );
}
