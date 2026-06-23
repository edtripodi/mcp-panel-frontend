import { useQuery } from "@tanstack/react-query";
import { SCOPE_TYPE_LABELS } from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type { ScopeType, SprintLite } from "../../../api/types";
import { Selector } from "../../../components/Selector";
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
    <Selector<SprintLite>
      items={shown}
      isLoading={isLoading}
      error={error}
      getKey={(s) => String(s.id)}
      getPrimary={(s) => s.title}
      getSecondary={(s) =>
        `#${s.id} · `
        + `${SCOPE_TYPE_LABELS[s.scope_type as ScopeType]?.label ?? s.scope_type}`
        + `:${s.scope_id} · hasta ${formatDate(s.ends_at)}`
      }
      searchable={false}
      value={value !== null ? String(value) : ""}
      onChange={(v) => onChange(v ? Number(v) : null)}
      label={label}
      description={effectiveDesc}
      isRequired={isRequired}
      isDisabled={isDisabled}
    />
  );
}
