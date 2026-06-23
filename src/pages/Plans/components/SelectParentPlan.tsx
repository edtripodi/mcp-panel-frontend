import { PLAN_KIND_LABELS, PLAN_STATUS_LABELS } from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type { PlanLite } from "../../../api/types";
import { Selector } from "../../../components/Selector";

interface PlansListResponse {
  items?: PlanLite[];
  results?: PlanLite[];
}

export interface SelectParentPlanProps {
  value: number | null;
  onChange: (planId: number | null) => void;
  label?: string;
  description?: string;
  isRequired?: boolean;
  /** Si true (default), restringe el listado a planes del caller (author o
   *  assignee). False para buscar entre todos los plans del catálogo. */
  mineOnly?: boolean;
  /** Filtros opcionales de scope. */
  scopeType?: string;
  scopeId?: string;
}

/** Selector de plan padre (o "plan relacionado") con typeahead client-side.
 *  Source: `GET /api/management/plans` con `mine_only=true` por default. */
export function SelectParentPlan({
  value, onChange,
  label = "Plan padre",
  description = "Plan al que este sub-plan cuelga. Hereda el sprint del padre.",
  isRequired = false,
  mineOnly = true,
  scopeType,
  scopeId,
}: SelectParentPlanProps) {
  return (
    <Selector<PlanLite>
      query={{
        key: [
          "getListarPlansForParentPicker",
          mineOnly ? "mine" : "all",
          scopeType ?? "",
          scopeId ?? "",
        ],
        fn: async () => {
          const params: Record<string, unknown> = { limit: 50 };
          if (mineOnly) params.mine_only = true;
          if (scopeType) params.scope_type = scopeType;
          if (scopeId) params.scope_id = scopeId;
          const raw = (await mcp.get<PlansListResponse | PlanLite[]>(
            "/api/management/plans", { params },
          )).data;
          if (Array.isArray(raw)) return raw;
          return raw.items ?? raw.results ?? [];
        },
        staleTime: 60_000,
      }}
      getKey={(p) => String(p.id)}
      getPrimary={(p) => `#${p.id} · ${p.title}`}
      getSecondary={(p) =>
        `${PLAN_KIND_LABELS[p.kind] ?? p.kind} · `
        + `${PLAN_STATUS_LABELS[p.status] ?? p.status} · `
        + `${p.scope_type}:${p.scope_id}`
      }
      getSearchText={(p) => `#${p.id} ${p.title}`}
      value={value !== null ? String(value) : ""}
      onChange={(v) => onChange(v ? Number(v) : null)}
      label={label}
      description={description}
      placeholder="Buscar por título…"
      isRequired={isRequired}
    />
  );
}
