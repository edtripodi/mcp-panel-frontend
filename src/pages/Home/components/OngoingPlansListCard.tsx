import { Button, ButtonGroup } from "@heroui/button";
import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Divider } from "@heroui/divider";
import {
  Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
} from "@heroui/modal";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, ClipboardList } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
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
import { pathForPlanKind } from "../utils/planKindRoutes";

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

type PlanFilter =
  | "todos" | "activos" | "finalizados" | "urgentes" | "vencidos";

const FILTER_OPTIONS: ReadonlyArray<{ value: PlanFilter; label: string }> = [
  { value: "todos", label: "Todos" },
  { value: "activos", label: "Activos" },
  { value: "finalizados", label: "Finalizados" },
  { value: "urgentes", label: "Urgentes" },
  { value: "vencidos", label: "Vencidos" },
];

const TERMINAL_STATUSES: ReadonlySet<PlanStatus> = new Set<PlanStatus>([
  "done", "fixed", "cancelled", "answered",
]);

function matchesFilter(plan: PlanLite, filter: PlanFilter, nowIso: string) {
  switch (filter) {
    case "todos":
      return true;
    case "activos":
      return !TERMINAL_STATUSES.has(plan.status);
    case "finalizados":
      return TERMINAL_STATUSES.has(plan.status);
    case "urgentes":
      return plan.priority === "critical" || plan.priority === "high";
    case "vencidos":
      return !!plan.deadline_at
        && plan.deadline_at < nowIso
        && !TERMINAL_STATUSES.has(plan.status);
  }
}

export interface OngoingPlansListCardProps {
  /** YYYY-MM-DD desde (inclusive). "" = sin filtro created_since. */
  desde: string;
  /** YYYY-MM-DD hasta (inclusive). "" = sin filtro created_until. */
  hasta: string;
}

/** Lista compacta de items cross-equipo creados dentro del período.
 *  Cada row abre un modal de confirmación antes de navegar a la página
 *  del kind correspondiente con el detalle auto-abierto (via
 *  `?detail=<id>` que resuelve `useOpenPlanDetailFromUrl` en el destino). */
export function OngoingPlansListCard({
  desde, hasta,
}: OngoingPlansListCardProps) {
  const navigate = useNavigate();
  const [pending, setPending] = useState<PlanLite | null>(null);
  const [filter, setFilter] = useState<PlanFilter>("todos");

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
  const filteredItems = useMemo(() => {
    if (filter === "todos") return items;
    const nowIso = new Date().toISOString();
    return items.filter((p) => matchesFilter(p, filter, nowIso));
  }, [items, filter]);

  const handleConfirm = () => {
    if (!pending) return;
    const path = pathForPlanKind(pending.kind, pending.id);
    setPending(null);
    navigate(path);
  };

  return (
    <>
      <Card shadow="sm" className="flex flex-col h-full min-h-0">
        <CardHeader className="flex flex-col items-start gap-1 flex-shrink-0 pb-2">
          <div className="flex items-center gap-2 w-full">
            <ClipboardList size={16} className="text-default-500" />
            <h2 className="text-base font-semibold text-foreground">
              Trabajo en curso
            </h2>
            <Chip size="sm" variant="flat" className="ml-1">
              {filteredItems.length} / {shownTotal}
            </Chip>
            <ButtonGroup
              size="sm"
              variant="bordered"
              className="ml-auto"
            >
              {FILTER_OPTIONS.map((opt) => {
                const active = opt.value === filter;
                return (
                  <Button
                    key={opt.value}
                    color={active ? "primary" : "default"}
                    variant={active ? "flat" : "bordered"}
                    onPress={() => setFilter(opt.value)}
                    aria-pressed={active}
                    className="h-6 min-w-0 px-2 text-[11px]"
                  >
                    {opt.label}
                  </Button>
                );
              })}
            </ButtonGroup>
            <Divider orientation="vertical" className="h-4" />
            <Link
              to="/plans"
              className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
            >
              Ver todo <ArrowUpRight size={12} />
            </Link>
          </div>
          <p className="text-xs text-default-500">
            Planes, tareas, bugs, feature requests y directivas del período
            (todos los estados).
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
              Sin items en el período.
            </p>
          )}
          {!q.isLoading
            && !q.error
            && items.length > 0
            && filteredItems.length === 0 && (
            <p className="text-sm text-default-500">
              Sin items que coincidan con el filtro.
            </p>
          )}
          <ul className="flex flex-col gap-1">
            {filteredItems.map((p) => (
              <PlanRow
                key={p.id}
                plan={p}
                onSelect={() => setPending(p)}
              />
            ))}
          </ul>
        </CardBody>
      </Card>

      <OpenDetailConfirmModal
        plan={pending}
        onCancel={() => setPending(null)}
        onConfirm={handleConfirm}
      />
    </>
  );
}

interface PlanRowProps {
  plan: PlanLite;
  onSelect: () => void;
}

function PlanRow({ plan, onSelect }: PlanRowProps) {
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
      <button
        type="button"
        onClick={onSelect}
        className="w-full flex items-center gap-1.5 rounded px-1.5 py-1 hover:bg-default-100 group text-left"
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
      </button>
    </li>
  );
}

interface OpenDetailConfirmModalProps {
  plan: PlanLite | null;
  onCancel: () => void;
  onConfirm: () => void;
}

function OpenDetailConfirmModal({
  plan, onCancel, onConfirm,
}: OpenDetailConfirmModalProps) {
  const kindLabel = plan ? (PLAN_KIND_LABELS[plan.kind] ?? plan.kind) : "";
  return (
    <Modal
      isOpen={plan != null}
      onClose={onCancel}
      size="sm"
      backdrop="opaque"
    >
      <ModalContent>
        <ModalHeader className="text-base">Abrir detalle</ModalHeader>
        <ModalBody className="text-sm">
          {plan && (
            <p>
              ¿Abrir el detalle de{" "}
              <span className="font-medium">
                {kindLabel} #{plan.id}
              </span>
              ? Vas a salir del dashboard y navegar a la sección
              correspondiente.
            </p>
          )}
          {plan && (
            <p className="text-default-500 text-xs italic">
              {plan.title}
            </p>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="light" size="sm" onPress={onCancel}>
            Cancelar
          </Button>
          <Button color="primary" size="sm" onPress={onConfirm}>
            Abrir
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
