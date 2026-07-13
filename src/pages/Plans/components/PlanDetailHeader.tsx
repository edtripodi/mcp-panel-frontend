import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { useQuery } from "@tanstack/react-query";
import { Check, Copy, Eye, Sparkles, UserCog } from "lucide-react";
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
  /** Callback para saltar a la tab "Eventos" desde el banner de "Origen"
   *  cuando el plan fue reclasificado. Si no se pasa, el banner igual se
   *  renderiza pero sin CTA. */
  onOpenEventsTab?: () => void;
}

export function PlanDetailHeader({
  plan, onOpenEventsTab,
}: PlanDetailHeaderProps) {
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
        <AppTooltip
          variant="action"
          title="Copia el ID al portapapeles para usarlo desde Claude Code"
        >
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
        </AppTooltip>
        {copyState === "error" && (
          <Chip size="sm" color="danger" variant="flat">
            No se pudo copiar al portapapeles
          </Chip>
        )}
        <Chip size="sm" variant="flat" color={KIND_COLOR[plan.kind]}>
          {PLAN_KIND_LABELS[plan.kind] ?? plan.kind}
        </Chip>
        {plan.status === "triaging" ? (
          <AppTooltip
            variant="action"
            title="El bot/team todavía no clasificó este reporte. Vos como autor mantenés visibilidad sobre el plan en cualquier status (#1421)."
          >
            <div>
              <Chip size="sm" {...statusChipProps(plan.status)}>
                {PLAN_STATUS_LABELS[plan.status] ?? plan.status}
              </Chip>
            </div>
          </AppTooltip>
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
        {plan.sprint_id != null && (
          <Chip size="sm" variant="flat" color="secondary">
            sprint #{plan.sprint_id}
          </Chip>
        )}
      </div>

      <h2 className="text-lg md:text-xl font-semibold text-foreground">
        {plan.title}
      </h2>

      {reclassify.reclassified && (
        <ReclassifyOriginBanner
          summary={reclassify}
          currentKind={plan.kind}
          devsById={devsById}
          onOpenEventsTab={onOpenEventsTab}
        />
      )}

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

interface ReclassifyOriginBannerProps {
  summary: ReturnType<typeof derivePlanReclassify>;
  currentKind: PlanFull["kind"];
  devsById: Map<number, LocalDev>;
  onOpenEventsTab?: () => void;
}

function ReclassifyOriginBanner({
  summary, currentKind, devsById, onOpenEventsTab,
}: ReclassifyOriginBannerProps) {
  const originalLabel = PLAN_KIND_LABELS[summary.originalKind]
    ?? summary.originalKind;
  const currentLabel = PLAN_KIND_LABELS[currentKind] ?? currentKind;
  const last = summary.last;
  const Icon = last?.actorKind === "triage_ai" ? Sparkles : UserCog;

  return (
    <div
      className="bg-secondary-50 border border-secondary-200 rounded-md p-3 flex flex-wrap items-start gap-3"
      role="note"
      aria-label="Origen del plan"
    >
      <Icon size={16} className="text-secondary shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0 text-xs space-y-1">
        <p className="font-medium text-secondary-800">
          Origen: fue reportado como <strong>{originalLabel}</strong>
          {" y reclasificado a "}
          <strong>{currentLabel}</strong>.
        </p>
        {last ? (
          <p className="text-secondary-700 flex flex-wrap items-center gap-x-1 gap-y-0.5">
            <span>{formatDateTime(last.at)}</span>
            <span aria-hidden="true">·</span>
            {last.actorKind === "triage_ai" ? (
              <span>Triage automático (IA)</span>
            ) : last.actorDevId != null ? (
              <span className="flex items-center gap-1">
                Por <DevName devId={last.actorDevId} devsById={devsById} />
              </span>
            ) : (
              <span>Actor desconocido</span>
            )}
          </p>
        ) : (
          <p className="text-secondary-700">
            El evento puntual no quedó documentado. Ver eventos para el detalle.
          </p>
        )}
      </div>
      {onOpenEventsTab && (
        <Button
          size="sm"
          variant="flat"
          color="secondary"
          startContent={<Eye size={14} />}
          onPress={onOpenEventsTab}
        >
          Ver eventos
        </Button>
      )}
    </div>
  );
}
