import { Select, SelectItem } from "@heroui/select";
import { useQuery } from "@tanstack/react-query";
import { mcp } from "../api/managementClient";
import type { Team } from "../api/types";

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
  const { data, isLoading } = useQuery({
    queryKey: ["getListarTeamsPicker"],
    queryFn: async () => (
      await mcp.get<Team[]>("/api/management/teams")
    ).data,
    staleTime: 60_000,
  });
  const teams = (data ?? []).filter(Boolean);

  return (
    <Select
      size="sm"
      variant="bordered"
      label={label}
      description={description}
      isLoading={isLoading}
      isRequired={isRequired}
      isDisabled={isDisabled}
      selectedKeys={value ? new Set([value]) : new Set()}
      onSelectionChange={(keys) => {
        const k = Array.from(keys)[0] as string | undefined;
        onChange(k ?? "");
      }}
      aria-label={ariaLabel ?? label}
    >
      <>
        {includeNone && <SelectItem key="">{noneLabel}</SelectItem>}
        {teams.map((t) => (
          <SelectItem key={t.slug} textValue={`${t.name} (${t.slug})`}>
            <div className="flex flex-col">
              <span className="text-sm">{t.name}</span>
              <span className="text-xs text-default-500">{t.slug}</span>
            </div>
          </SelectItem>
        ))}
      </>
    </Select>
  );
}
