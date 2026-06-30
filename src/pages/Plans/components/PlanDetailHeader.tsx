import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Tooltip } from "@heroui/tooltip";
import { useQuery } from "@tanstack/react-query";
import { Check, Copy, Sparkles, UserCog } from "lucide-react";
import { useMemo, useState } from "react";
import { mcp } from "../../../api/managementClient";
import {
  PLAN_KIND_LABELS, PLAN_PRIORITY_LABELS, PLAN_STATUS_LABELS,
  scopeTypeLabel,
} from "../../../api/labels";
import type { LocalDev, PlanEvent, PlanFull } from "../../../api/types";
import { DevName } from "../../../components/DevName";
import { derivePlanReclassify } from "../../../lib/derivePlanReclassify";
import { formatDateTime } from "../utils/formatDateTime";
import { formatDeadline } from "../utils/formatDeadline";
import {
  KIND_COLOR, PRIORITY_COLOR, statusChipProps,
} from "../utils/planChipColors";

export interface PlanDetailHeaderProps {
  plan: PlanFull;
}

export function PlanDetailHeader({ plan }: PlanDetailHeaderProps) {
  // Resolver author_dev_id / assigned_dev_id → nombre cuando el get_plan
  // no devuelve el objeto expandido. Shared cache con la tabla.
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

  // Camino A para mostrar el chip "Reportado como X" en el header: pedir
  // events si el BE todavía no expone los campos derivados (FR #1484 al
  // MCP). Cuando el FR entregue, `plan.original_kind`/`plan.reclassified`
  // van a estar definidos y `enabled` se apaga — la utility ya prefiere
  // los campos del plan sobre la derivación desde events. Compartimos la
  // query key con `PlanEventsTab` para que el fetch se cachee.
  const caminoBReady = plan.original_kind !== undefined
    && plan.reclassified !== undefined;
  const { data: eventsForReclassify } = useQuery({
    queryKey: ["getListarPlanEvents", plan.id],
    queryFn: async () => (
      await mcp.get<PlanEvent[]>(`/api/management/plans/${plan.id}/events`)
    ).data,
    enabled: !caminoBReady,
    staleTime: 60 * 1000,
  });
  const reclassify = useMemo(
    () => derivePlanReclassify(eventsForReclassify, plan),
    [eventsForReclassify, plan],
  );

  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");
  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(String(plan.id));
      setCopyState("copied");
      setTimeout(() => setCopyState("idle"), 1500);
    } catch {
      setCopyState("error");
      setTimeout(() => setCopyState("idle"), 2000);
    }
  };

  return (
    <header className="px-4 md:px-6 py-4 border-b border-divider space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <code className="text-xs text-default-500">#{plan.id}</code>
        <Tooltip content="Copia el ID al portapapeles para usarlo desde Claude Code">
          <Button
            size="sm"
            variant="flat"
            color={copyState === "copied" ? "success" : "default"}
            isIconOnly
            aria-label={`Copiar ID #${plan.id}`}
            onPress={handleCopyId}
          >
            {copyState === "copied" ? <Check size={14} /> : <Copy size={14} />}
          </Button>
        </Tooltip>
        {copyState === "error" && (
          <Chip size="sm" color="danger" variant="flat">
            No se pudo copiar al portapapeles
          </Chip>
        )}
        <Chip size="sm" variant="flat" color={KIND_COLOR[plan.kind]}>
          {PLAN_KIND_LABELS[plan.kind] ?? plan.kind}
        </Chip>
        {plan.status === "triaging" ? (
          <Tooltip content="El bot/team todavía no clasificó este reporte. Vos como autor mantenés visibilidad sobre el plan en cualquier status (#1421).">
            <div>
              <Chip size="sm" {...statusChipProps(plan.status)}>
                {PLAN_STATUS_LABELS[plan.status] ?? plan.status}
              </Chip>
            </div>
          </Tooltip>
        ) : (
          <Chip size="sm" {...statusChipProps(plan.status)}>
            {PLAN_STATUS_LABELS[plan.status] ?? plan.status}
          </Chip>
        )}
        {plan.priority ? (
          <Chip size="sm" variant="bordered" color={PRIORITY_COLOR[plan.priority]}>
            {PLAN_PRIORITY_LABELS[plan.priority]}
          </Chip>
        ) : (
          <Chip size="sm" variant="bordered" color="default">
            Sin prioridad
          </Chip>
        )}
        {plan.parent_plan_id && (
          <Chip size="sm" variant="bordered" color="default">
            sub-plan de #{plan.parent_plan_id}
          </Chip>
        )}
        {reclassify.reclassified && (
          <ReclassifyChip
            summary={reclassify}
            devsById={devsById}
          />
        )}
        {plan.sprint_id != null && (
          <Chip size="sm" variant="flat" color="secondary">
            sprint #{plan.sprint_id}
          </Chip>
        )}
      </div>

      <h2 className="text-lg md:text-xl font-semibold text-foreground">
        {plan.title}
      </h2>

      <dl className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-2 md:gap-4 text-xs">
        <Field className="col-span-4 md:col-span-4 xl:col-span-3" label="Scope">
          <span className="text-default-700">
            {scopeTypeLabel(plan.scope_type)}
            {plan.scope_type !== "global" && (
              <>
                {" · "}
                <code>{plan.scope_id}</code>
              </>
            )}
          </span>
        </Field>
        <Field className="col-span-4 md:col-span-4 xl:col-span-3" label="Author">
          <DevName
            actor={plan.author}
            devId={plan.author_dev_id}
            devsById={devsById}
            showSelfBadge
            placeholder="Author no disponible"
          />
        </Field>
        <Field className="col-span-4 md:col-span-4 xl:col-span-3" label="Assignee">
          {plan.assignee || plan.assigned_dev_id != null ? (
            <DevName
              actor={plan.assignee}
              devId={plan.assigned_dev_id}
              devsById={devsById}
              showSelfBadge
            />
          ) : plan.assigned_team_role_slug ? (
            <Chip size="sm" variant="flat" color="default">
              Equipo: {plan.assigned_team_role_slug}
            </Chip>
          ) : (
            <span className="text-default-400">Sin asignar</span>
          )}
        </Field>
        <Field className="col-span-4 md:col-span-4 xl:col-span-3" label="Deadline">
          <span>{formatDeadline(plan.deadline_at)}</span>
        </Field>
        {plan.git_branch && (
          <Field className="col-span-4 md:col-span-8 xl:col-span-6" label="Branch">
            <code className="break-all">{plan.git_branch}</code>
          </Field>
        )}
      </dl>
    </header>
  );
}

function Field({
  label, children, className,
}: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-default-400 mb-0.5">{label}</dt>
      <dd className="flex flex-wrap items-center gap-1 text-default-700">
        {children}
      </dd>
    </div>
  );
}

interface ReclassifyChipProps {
  summary: ReturnType<typeof derivePlanReclassify>;
  devsById: Map<number, LocalDev>;
}

function ReclassifyChip({ summary, devsById }: ReclassifyChipProps) {
  const originalLabel = PLAN_KIND_LABELS[summary.originalKind]
    ?? summary.originalKind;
  const Icon = summary.last?.actorKind === "triage_ai" ? Sparkles : UserCog;

  return (
    <Tooltip content={<ReclassifyTooltipBody summary={summary} devsById={devsById} />}>
      <Chip
        size="sm"
        variant="bordered"
        color="secondary"
        startContent={<Icon size={12} />}
      >
        Reportado como {originalLabel}
      </Chip>
    </Tooltip>
  );
}

function ReclassifyTooltipBody({
  summary, devsById,
}: ReclassifyChipProps) {
  const last = summary.last;
  if (!last) {
    return (
      <div className="text-xs max-w-xs">
        <p className="text-default-700">
          El plan fue reclasificado en algún punto. El evento puntual no
          quedó documentado — revisá la tab Eventos para el detalle.
        </p>
      </div>
    );
  }
  const actor: React.ReactNode = last.actorKind === "triage_ai"
    ? <span className="text-secondary-700">Triage IA</span>
    : last.actorDevId != null
      ? <DevName devId={last.actorDevId} devsById={devsById} />
      : <span className="text-default-500">Actor desconocido</span>;
  return (
    <div className="text-xs max-w-xs space-y-1">
      <p>
        <span className="text-default-500">Reclasificado el </span>
        <span className="text-default-700">{formatDateTime(last.at)}</span>
      </p>
      <p>
        <span className="text-default-500">Por </span>
        {actor}
      </p>
    </div>
  );
}
