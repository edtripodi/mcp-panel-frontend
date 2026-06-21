import { Autocomplete, AutocompleteItem } from "@heroui/autocomplete";
import { useQuery } from "@tanstack/react-query";
import { mcp } from "../api/managementClient";
import { LocalDev } from "../api/types";

export interface LocalDevAutocompleteProps {
  /** Email del dev seleccionado. Submitea el caller. */
  value: string;
  onChange: (email: string) => void;
  /** Si true, incluye también devs deshabilitados. Default: false. */
  includeDisabled?: boolean;
  /** Si true, incluye service accounts (`auth_provider='legacy'`). Default: false. */
  includeServiceAccounts?: boolean;
  /** Filtro por team_role.slug — sólo devs miembros de ese team. */
  teamSlug?: string;
  label?: string;
  placeholder?: string;
  isRequired?: boolean;
}

/** Autocomplete que lista devs LOCALES del MCP (tabla `dev`). Usar para
 *  flujos como "agregar member a un team", "asignar plan", etc. — donde
 *  el target debe ser un dev ya pre-aprobado en el MCP, NO un user
 *  cualquiera del SSO. Para el flujo de "pre-aprobar SSO user", usar
 *  `SSOUsersPicker` que sí lista contra el auth server.
 *
 *  El filtrado es client-side via `defaultItems` + `useFilter` interno
 *  de HeroUI/react-aria — NO controlamos `inputValue` para evitar la
 *  race-condition donde el `textValue` del item seleccionado se
 *  interpreta como nueva búsqueda y vacía la lista. */
export function LocalDevAutocomplete({
  value, onChange,
  includeDisabled = false,
  includeServiceAccounts = false,
  teamSlug,
  label = "Dev",
  placeholder = "Buscar por nombre o email…",
  isRequired = false,
}: LocalDevAutocompleteProps) {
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
    : all.filter((d) => !(d.auth_provider === "legacy" && d.email?.endsWith?.("@service.local")));

  return (
    <Autocomplete
      size="sm"
      variant="bordered"
      label={label}
      placeholder={placeholder}
      isLoading={isLoading}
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
