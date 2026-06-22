import { Select, SelectItem } from "@heroui/select";
import { useQuery } from "@tanstack/react-query";
import { SCOPE_TYPE_LABELS } from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type { ScopeType, SprintLite } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { formatDate } from "../utils/formatDateTime";

export interface SelectSprintProps {
  value: number | null;
  onChange: (sprintId: number | null) => void;
  label?: string;
  description?: string;
  isRequired?: boolean;
  isDisabled?: boolean;
  /** Si se provee, prioriza sprints cuyo scope matchea (mismo
   *  scope_type+scope_id, o global, o `allow_direct_plan_link`). Si ninguno
   *  matchea, fallback a TODOS los sprints activos del caller. */
  scopeType?: string;
  scopeId?: string;
}

/** Selector de sprint activo. Source: `GET /api/management/sprints/mine` —
 *  devuelve los sprints donde el caller es miembro del owner_team_role y
 *  están dentro de `[starts_at, ends_at]`. */
export function SelectSprint({
  value, onChange,
  label = "Sprint",
  description,
  isRequired = false,
  isDisabled = false,
  scopeType,
  scopeId,
}: SelectSprintProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["getListarMisSprints"],
    queryFn: async () => (
      await mcp.get<SprintLite[]>("/api/management/sprints/mine")
    ).data,
    staleTime: 60_000,
  });

  const all = (data ?? []).filter(Boolean);
  const scopeMatch = (s: SprintLite) =>
    (s.scope_type === scopeType && s.scope_id === scopeId) ||
    s.scope_type === "global" ||
    s.allow_direct_plan_link;
  const matching = (scopeType && scopeId)
    ? all.filter(scopeMatch)
    : all;
  const shown = matching.length > 0 ? matching : all;
  const showingFallback =
    scopeType != null && scopeId != null &&
    matching.length === 0 && all.length > 0;

  const effectiveDesc = description ?? (
    showingFallback
      ? "No hay sprints de tu mismo scope; mostramos todos los activos. El backend valida la compatibilidad."
      : "Sprints activos donde sos miembro del owner team."
  );

  return (
    <div className="space-y-1">
      <Select
        size="sm"
        variant="bordered"
        label={label}
        isLoading={isLoading}
        isRequired={isRequired}
        isDisabled={isDisabled}
        selectedKeys={value !== null ? new Set([String(value)]) : new Set()}
        onSelectionChange={(keys) => {
          const k = Array.from(keys)[0] as string | undefined;
          onChange(k ? Number(k) : null);
        }}
        description={effectiveDesc}
        aria-label={label}
      >
        {shown.map((s) => (
          <SelectItem key={String(s.id)} textValue={s.title}>
            <div className="flex flex-col">
              <span className="text-sm">{s.title}</span>
              <span className="text-xs text-default-500">
                #{s.id} ·{" "}
                {SCOPE_TYPE_LABELS[s.scope_type as ScopeType]?.label
                  ?? s.scope_type}:{s.scope_id} · hasta{" "}
                {formatDate(s.ends_at)}
              </span>
            </div>
          </SelectItem>
        ))}
      </Select>
      {error && <ApiErrorMessage error={error} variant="inline" />}
    </div>
  );
}
