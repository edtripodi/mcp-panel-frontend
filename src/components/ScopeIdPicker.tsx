import { Autocomplete, AutocompleteItem } from "@heroui/autocomplete";
import { Chip } from "@heroui/chip";
import { Input } from "@heroui/input";
import { Select, SelectItem } from "@heroui/select";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { mcp } from "../api/managementClient";
import { FrontendProjectLite, ScopeType, ServiceLite } from "../api/types";

export interface ScopeIdPickerProps {
  scopeType: ScopeType | string;
  /** Lista de scope_ids elegidos. Para `global` siempre `["*"]`. Para
   *  `cross`, 0 o 1 elemento. Para `service`/`frontend_project`, N. */
  value: string[];
  onChange: (scopeIds: string[]) => void;
}

/** Picker contextual de `scope_id` con multi-selección.
 *
 *    service          → multi-select Select contra /api/management/services
 *    frontend_project → multi-select Select contra /api/management/frontend_projects
 *    cross            → Input libre single-value (cross-stack labels son ad-hoc)
 *    global           → fija ["*"] y se oculta
 *
 *  Multi-select habilita el flujo "este dev cubre fe_boxito + fe_gotita" en
 *  un solo "Agregar". El consumer hace fan-out (1 POST por scope_id). */
export function ScopeIdPicker({
  scopeType, value, onChange,
}: ScopeIdPickerProps) {
  // Cross/global: forzar shape canónico cuando se cambia el scope_type.
  useEffect(() => {
    if (scopeType === "global") {
      if (value.length !== 1 || value[0] !== "*") onChange(["*"]);
    }
  }, [scopeType, value, onChange]);

  if (scopeType === "global") {
    return null;
  }

  if (scopeType === "service") {
    return (
      <ServiceMultiPicker value={value} onChange={onChange} />
    );
  }

  if (scopeType === "frontend_project") {
    return (
      <FrontendProjectMultiPicker value={value} onChange={onChange} />
    );
  }

  // cross o cualquier scope_type custom → input libre, single-value.
  // Mapeamos string[] ↔ string (vacío = []).
  const single = value[0] ?? "";
  return (
    <Input
      size="sm"
      variant="bordered"
      label="Scope cross-stack"
      placeholder="Ej. rendiciones-payments"
      description="Etiqueta libre cross-stack. Inventá un nombre identificatorio del flujo."
      value={single}
      onValueChange={(v) => onChange(v.trim() ? [v.trim()] : [])}
    />
  );
}

function ServiceMultiPicker({
  value, onChange,
}: { value: string[]; onChange: (slugs: string[]) => void }) {
  const { data, isLoading } = useQuery({
    queryKey: ["getListarServicesPicker"],
    queryFn: async () => (
      await mcp.get<ServiceLite[]>("/api/management/services")
    ).data,
    staleTime: 60_000,
  });
  const services = (data ?? []).filter(Boolean);
  return (
    <Select
      size="sm"
      variant="bordered"
      label="Backend / servicio"
      description="Podés seleccionar varios — se crea una membership por cada uno."
      isLoading={isLoading}
      selectionMode="multiple"
      selectedKeys={new Set(value)}
      onSelectionChange={(keys) =>
        onChange(Array.from(keys as Iterable<string>))
      }
      renderValue={(items) => (
        <div className="flex flex-wrap gap-1">
          {items.map((it) => (
            <Chip key={String(it.key)} size="sm" variant="flat">
              {String(it.key)}
            </Chip>
          ))}
        </div>
      )}
    >
      {services.map((s) => (
        <SelectItem key={s.slug} textValue={`${s.name} (${s.slug})`}>
          <div className="flex flex-col">
            <span className="text-sm">{s.name}</span>
            <span className="text-xs text-default-500">
              {s.slug}{s.stack ? ` · ${s.stack}` : ""}
            </span>
          </div>
        </SelectItem>
      ))}
    </Select>
  );
}

function FrontendProjectMultiPicker({
  value, onChange,
}: { value: string[]; onChange: (slugs: string[]) => void }) {
  const { data, isLoading } = useQuery({
    queryKey: ["getListarFrontendProjectsPicker"],
    queryFn: async () => (
      await mcp.get<FrontendProjectLite[]>("/api/management/frontend_projects")
    ).data,
    staleTime: 60_000,
  });
  const projects = (data ?? []).filter(Boolean);
  return (
    <Select
      size="sm"
      variant="bordered"
      label="Proyecto frontend"
      description="Podés seleccionar varios — se crea una membership por cada uno."
      isLoading={isLoading}
      selectionMode="multiple"
      selectedKeys={new Set(value)}
      onSelectionChange={(keys) =>
        onChange(Array.from(keys as Iterable<string>))
      }
      renderValue={(items) => (
        <div className="flex flex-wrap gap-1">
          {items.map((it) => (
            <Chip key={String(it.key)} size="sm" variant="flat">
              {String(it.key)}
            </Chip>
          ))}
        </div>
      )}
    >
      {projects.map((p) => (
        <SelectItem key={p.slug} textValue={`${p.name} (${p.slug})`}>
          <div className="flex flex-col">
            <span className="text-sm">{p.name}</span>
            <span className="text-xs text-default-500">
              {p.slug}
              {p.consumes.length > 0 && ` · consume ${p.consumes.join(", ")}`}
            </span>
          </div>
        </SelectItem>
      ))}
    </Select>
  );
}

// Re-export por compat: si hay otro consumer single-pick.
export { Autocomplete, AutocompleteItem };
