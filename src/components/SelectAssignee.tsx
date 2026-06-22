import { Autocomplete, AutocompleteItem } from "@heroui/autocomplete";
import { useQuery } from "@tanstack/react-query";
import { mcp } from "../api/managementClient";
import type { LocalDev } from "../api/types";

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
 *  Reemplaza a `LocalDevAutocomplete` con la API unificada de los demás
 *  selectores (label/description/isRequired/etc.).
 *
 *  El filtrado es client-side via `defaultItems` + `useFilter` interno de
 *  HeroUI/react-aria — NO controlamos `inputValue` para evitar la
 *  race-condition donde el `textValue` del item seleccionado se interpreta
 *  como nueva búsqueda y vacía la lista.
 *
 *  CLAUDE.md regla 24: `isVirtualized={false}` para evitar el bug visual
 *  con items que tienen `description`. */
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
  const params: Record<string, string> = {};
  if (!includeDisabled) params.enabled = "true";
  if (teamSlug) params.team = teamSlug;

  const { data, isLoading } = useQuery({
    queryKey: ["getListarLocalDevsAutocomplete", includeDisabled, teamSlug],
    queryFn: async () => (
      await mcp.get<LocalDev[]>("/api/management/devs", { params })
    ).data,
  });

  const all: LocalDev[] = (data ?? []).filter(Boolean);
  const items = includeServiceAccounts
    ? all
    : all.filter(
        (d) => !(d.auth_provider === "legacy" && d.email?.endsWith?.("@service.local")),
      );

  return (
    <Autocomplete
      size="sm"
      variant="bordered"
      label={label}
      description={description}
      placeholder={placeholder}
      isLoading={isLoading}
      isVirtualized={false}
      defaultItems={items}
      selectedKey={value || null}
      onSelectionChange={(key) => onChange(key ? String(key) : "")}
      isRequired={isRequired}
      aria-label={label}
    >
      {(d: LocalDev) => (
        <AutocompleteItem
          key={d.email}
          textValue={`${d.name ?? d.email} (${d.email})`}
          description={d.auth_provider === "sso" ? "SSO" : d.auth_provider}
        >
          <div className="flex flex-col">
            <span className="text-sm">{d.name ?? "—"}</span>
            <span className="text-xs text-default-500">{d.email}</span>
          </div>
        </AutocompleteItem>
      )}
    </Autocomplete>
  );
}
