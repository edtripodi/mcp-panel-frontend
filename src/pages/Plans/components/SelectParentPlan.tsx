import {
  Autocomplete, AutocompleteItem,
} from "@heroui/autocomplete";
import { useQuery } from "@tanstack/react-query";
import { PLAN_KIND_LABELS, PLAN_STATUS_LABELS } from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type { PlanLite } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";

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
 *  Source: `GET /api/management/plans` con `mine_only=true` por default.
 *  CLAUDE.md regla 24: `isVirtualized={false}` para evitar el bug visual
 *  con items con `description`. */
export function SelectParentPlan({
  value, onChange,
  label = "Plan padre",
  description = "Plan al que este sub-plan cuelga. Hereda el sprint del padre.",
  isRequired = false,
  mineOnly = true,
  scopeType,
  scopeId,
}: SelectParentPlanProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: [
      "getListarPlansForParentPicker",
      mineOnly ? "mine" : "all",
      scopeType ?? "",
      scopeId ?? "",
    ],
    queryFn: async () => {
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
  });

  const items = (data ?? []).filter(Boolean);

  return (
    <div className="space-y-1">
      <Autocomplete
        size="sm"
        variant="bordered"
        label={label}
        description={description}
        isRequired={isRequired}
        isLoading={isLoading}
        isVirtualized={false}
        defaultItems={items}
        selectedKey={value !== null ? String(value) : null}
        onSelectionChange={(key) => onChange(key ? Number(key) : null)}
        placeholder="Buscar por título…"
        aria-label={label}
      >
        {(p: PlanLite) => (
          <AutocompleteItem
            key={String(p.id)}
            textValue={`#${p.id} ${p.title}`}
          >
            <div className="flex flex-col">
              <span className="text-sm">#{p.id} · {p.title}</span>
              <span className="text-xs text-default-500">
                {PLAN_KIND_LABELS[p.kind] ?? p.kind} ·{" "}
                {PLAN_STATUS_LABELS[p.status] ?? p.status} ·{" "}
                {p.scope_type}:{p.scope_id}
              </span>
            </div>
          </AutocompleteItem>
        )}
      </Autocomplete>
      {error && <ApiErrorMessage error={error} variant="inline" />}
    </div>
  );
}
