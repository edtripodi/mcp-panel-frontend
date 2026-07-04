import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { useMemo } from "react";
import { mcp } from "../../../../api/managementClient";
import {
  PLAN_KIND_LABELS, PLAN_PRIORITY_LABELS, PLAN_STATUS_LABELS,
} from "../../../../api/labels";
import type { LocalDev, PlanLite } from "../../../../api/types";
import { CopyButton } from "../../../../components/CopyButton";
import { assigneeLabel } from "../../utils/assigneeLabel";
import { formatDeadline } from "../../utils/formatDeadline";
import {
  KIND_COLOR, PRIORITY_COLOR, statusChipProps,
} from "../../utils/planChipColors";

export interface PlanSubplansTabProps {
  subPlans: PlanLite[];
  /** Si el contenedor soporta navegación (ej. modal recargable), recibe el
   *  click sobre una row para abrir el sub-plan. Opcional — sin handler la
   *  fila solo se muestra como información. */
  onOpenSub?: (planId: number) => void;
}

export function PlanSubplansTab({ subPlans, onOpenSub }: PlanSubplansTabProps) {
  const items = (subPlans ?? []).filter(Boolean);
  // Mapeo id → dev para resolver nombres en lugar de mostrar `dev #N`.
  // Shared cache con la tabla de plans (mismo queryKey).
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
  if (items.length === 0) {
    return (
      <p className="text-default-500">
        Este plan no tiene sub-plans.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <CopyButton
          text={buildSubplansText(items, devsById)}
          label="Copiar sub-plans"
          tooltip="Copiar la lista de sub-plans"
        />
      </div>
      <ul className="space-y-2">
        {items.map((p) => (
        <li
          key={p.id}
          className="border border-default-200 rounded-md p-3 flex items-start gap-3"
        >
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <code className="text-xs text-default-500">#{p.id}</code>
              <Chip size="sm" variant="flat" color={KIND_COLOR[p.kind]}>
                {PLAN_KIND_LABELS[p.kind] ?? p.kind}
              </Chip>
              <Chip size="sm" {...statusChipProps(p.status)}>
                {PLAN_STATUS_LABELS[p.status] ?? p.status}
              </Chip>
              {p.priority && (
                <Chip
                  size="sm"
                  variant="bordered"
                  color={PRIORITY_COLOR[p.priority]}
                >
                  {PLAN_PRIORITY_LABELS[p.priority]}
                </Chip>
              )}
            </div>
            <p className="text-sm">{p.title}</p>
            <p className="text-xs text-default-500 mt-1">
              {(() => {
                const a = assigneeLabel(p, devsById);
                return a?.label ? `Asignado a ${a.label}` : "Sin asignar";
              })()}
              {" · "}
              {formatDeadline(p.deadline_at)}
            </p>
          </div>
          {onOpenSub && (
            <Button
              isIconOnly
              size="sm"
              radius="full"
              variant="light"
              aria-label="Abrir sub-plan"
              onPress={() => onOpenSub(p.id)}
            >
              <ChevronRight size={16} />
            </Button>
          )}
        </li>
      ))}
      </ul>
    </div>
  );
}

function buildSubplansText(
  items: PlanLite[],
  devsById: Map<number, LocalDev>,
): string {
  return items.map((p) => {
    const chips = [
      PLAN_KIND_LABELS[p.kind] ?? p.kind,
      PLAN_STATUS_LABELS[p.status] ?? p.status,
    ];
    if (p.priority) chips.push(PLAN_PRIORITY_LABELS[p.priority]);
    const a = assigneeLabel(p, devsById);
    const asignado = a?.label ? `Asignado a ${a.label}` : "Sin asignar";
    return `- #${p.id} [${chips.join(" · ")}] ${p.title}\n  ${asignado} · ${formatDeadline(p.deadline_at)}`;
  }).join("\n");
}
