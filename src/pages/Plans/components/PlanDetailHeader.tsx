import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Tooltip } from "@heroui/tooltip";
import { useQuery } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import { useMemo, useState } from "react";
import { mcp } from "../../../api/managementClient";
import {
  PLAN_KIND_LABELS, PLAN_PRIORITY_LABELS, PLAN_STATUS_LABELS,
  scopeTypeLabel,
} from "../../../api/labels";
import type { LocalDev, PlanFull } from "../../../api/types";
import { formatDeadline } from "../utils/formatDeadline";
import {
  KIND_COLOR, PRIORITY_COLOR, STATUS_COLOR,
} from "../utils/planChipColors";

export interface PlanDetailHeaderProps {
  plan: PlanFull;
}

export function PlanDetailHeader({ plan }: PlanDetailHeaderProps) {
  // Resolver assigned_dev_id → nombre cuando el get_plan no devuelve el
  // objeto assignee. Shared cache con la tabla.
  const { data: devsList } = useQuery({
    queryKey: ["getListarDevsResolver"],
    queryFn: async () => (
      await mcp.get<LocalDev[]>("/api/management/devs")
    ).data,
    staleTime: 5 * 60 * 1000,
  });
  const resolvedDevName = useMemo(() => {
    if (plan.assigned_dev_id == null) return null;
    return (devsList ?? []).find((d) => d?.id === plan.assigned_dev_id)?.name ?? null;
  }, [devsList, plan.assigned_dev_id]);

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
        <Chip size="sm" variant="flat" color={STATUS_COLOR[plan.status]}>
          {PLAN_STATUS_LABELS[plan.status] ?? plan.status}
        </Chip>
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
          <span>{plan.author?.name ?? "Author no disponible"}</span>
          {plan.author?.is_self && (
            <Chip size="sm" variant="flat" color="primary">vos</Chip>
          )}
        </Field>
        <Field className="col-span-4 md:col-span-4 xl:col-span-3" label="Assignee">
          {plan.assignee?.name ? (
            <>
              <span>{plan.assignee.name}</span>
              {plan.assignee.is_self && (
                <Chip size="sm" variant="flat" color="primary">vos</Chip>
              )}
            </>
          ) : plan.assigned_dev_id != null ? (
            <span>{resolvedDevName ?? `dev #${plan.assigned_dev_id}`}</span>
          ) : plan.assigned_team_role_slug ? (
            <Chip size="sm" variant="flat" color="default">
              team: {plan.assigned_team_role_slug}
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
