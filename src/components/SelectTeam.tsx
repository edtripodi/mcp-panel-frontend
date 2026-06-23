import { mcp } from "../api/managementClient";
import type { Team } from "../api/types";
import { Selector } from "./Selector";

export interface SelectTeamProps {
  /** Slug del team seleccionado. "" = sin selección. */
  value: string;
  onChange: (slug: string) => void;
  /** Si true, muestra opción "ninguna" arriba. Default false (para forms
   *  required); cambialo a true en filtros opcionales. */
  includeNone?: boolean;
  noneLabel?: string;
  label?: string;
  description?: string;
  isRequired?: boolean;
  isDisabled?: boolean;
  ariaLabel?: string;
}

/** Selector estandarizado de TeamRole (catálogo de `/api/management/teams`).
 *  Reusable para filtros, forms de asignación, y vistas de métricas. */
export function SelectTeam({
  value, onChange,
  includeNone = false,
  noneLabel = "Todos",
  label = "Team",
  description,
  isRequired = false,
  isDisabled = false,
  ariaLabel,
}: SelectTeamProps) {
  return (
    <Selector<Team>
      query={{
        key: ["getListarTeamsPicker"],
        fn: async () => (
          await mcp.get<Team[]>("/api/management/teams")
        ).data,
        staleTime: 60_000,
      }}
      getKey={(t) => t.slug}
      getPrimary={(t) => t.name}
      getSecondary={(t) => t.slug}
      getSearchText={(t) => `${t.name} (${t.slug})`}
      searchable={false}
      value={value}
      onChange={onChange}
      includeNone={includeNone}
      noneLabel={noneLabel}
      label={label}
      description={description}
      isRequired={isRequired}
      isDisabled={isDisabled}
      ariaLabel={ariaLabel}
    />
  );
}
