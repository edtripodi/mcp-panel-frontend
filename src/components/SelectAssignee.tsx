import { mcp } from "../api/managementClient";
import type { LocalDev } from "../api/types";
import { Selector } from "./Selector";

export interface SelectAssigneeProps {
  /** Email del dev seleccionado. Submitea el caller. */
  value: string;
  onChange: (email: string) => void;
  label?: string;
  description?: string;
  placeholder?: string;
  isRequired?: boolean;
  /** Filtra por team_role.slug — solo devs miembros de ese team. */
  teamSlug?: string;
  /** Si true, incluye devs deshabilitados. Default false. */
  includeDisabled?: boolean;
  /** Si true, incluye service accounts (`auth_provider='legacy'`).
   *  Default false. */
  includeServiceAccounts?: boolean;
}

/** Autocomplete estandarizado de devs locales del MCP (tabla `dev`).
 *  Filtra server-side por `enabled`/`team` y client-side excluye service
 *  accounts por default. */
export function SelectAssignee({
  value, onChange,
  label = "Dev",
  description,
  placeholder = "Buscar por nombre o email…",
  isRequired = false,
  teamSlug,
  includeDisabled = false,
  includeServiceAccounts = false,
}: SelectAssigneeProps) {
  return (
    <Selector<LocalDev>
      query={{
        key: ["getListarLocalDevsAutocomplete", includeDisabled,
          teamSlug ?? "", includeServiceAccounts],
        fn: async () => {
          const params: Record<string, string> = {};
          if (!includeDisabled) params.enabled = "true";
          if (teamSlug) params.team = teamSlug;
          const all = (await mcp.get<LocalDev[]>("/api/management/devs",
            { params })).data ?? [];
          return includeServiceAccounts
            ? all
            : all.filter(
                (d) => !(d.auth_provider === "legacy"
                  && d.email?.endsWith?.("@service.local")),
              );
        },
      }}
      getKey={(d) => d.email}
      getPrimary={(d) => d.name ?? "Dev sin nombre"}
      getSecondary={(d) => d.email}
      getSearchText={(d) => `${d.name ?? d.email} (${d.email})`}
      value={value}
      onChange={onChange}
      label={label}
      description={description}
      placeholder={placeholder}
      isRequired={isRequired}
    />
  );
}
