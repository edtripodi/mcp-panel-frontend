import { Input } from "@heroui/input";
import { Select, SelectItem } from "@heroui/select";
import { useQuery } from "@tanstack/react-query";
import { mcp } from "../../../api/managementClient";
import { SCOPE_TYPE_LABELS } from "../../../api/labels";
import type {
  FrontendProjectLite, ScopeType, ServiceLite,
} from "../../../api/types";
import { VALID_SCOPE_TYPES } from "../../../api/types";

export interface ScopeFilterProps {
  scopeType: ScopeType | "";
  scopeId: string;
  onChange: (next: { scope_type: ScopeType | ""; scope_id: string }) => void;
}

/** Filtro de scope para Plans — single-value. Cada control toma el ancho
 *  completo del contenedor (stack vertical), para encajar tanto en
 *  contenedores anchos (form de creación) como angostos (popover). */
export function ScopeFilter({ scopeType, scopeId, onChange }: ScopeFilterProps) {
  return (
    <div className="space-y-3 w-full">
      <Select
        size="sm"
        variant="bordered"
        label="Scope"
        selectedKeys={scopeType ? new Set([scopeType]) : new Set()}
        onSelectionChange={(keys) => {
          const k = Array.from(keys)[0] as ScopeType | undefined;
          if (!k) {
            onChange({ scope_type: "", scope_id: "" });
            return;
          }
          // Al cambiar de type, reseteamos el id (los catálogos no se cruzan).
          // global → scope_id fijo en "*".
          onChange({ scope_type: k, scope_id: k === "global" ? "*" : "" });
        }}
        aria-label="Tipo de scope"
      >
        <>
          <SelectItem key="">Todos</SelectItem>
          {VALID_SCOPE_TYPES.map((s) => (
            <SelectItem key={s} textValue={SCOPE_TYPE_LABELS[s].label}>
              {SCOPE_TYPE_LABELS[s].label}
            </SelectItem>
          ))}
        </>
      </Select>

      {scopeType === "service" && (
        <ServiceSingleSelect
          value={scopeId}
          onChange={(v) => onChange({ scope_type: "service", scope_id: v })}
        />
      )}
      {scopeType === "frontend_project" && (
        <FrontendProjectSingleSelect
          value={scopeId}
          onChange={(v) => onChange({ scope_type: "frontend_project", scope_id: v })}
        />
      )}
      {scopeType === "cross" && (
        <Input
          size="sm"
          variant="bordered"
          label="ID cross-stack"
          placeholder="ej. rendiciones-payments"
          value={scopeId}
          onValueChange={(v) => onChange({ scope_type: "cross", scope_id: v })}
        />
      )}
    </div>
  );
}

function ServiceSingleSelect({
  value, onChange,
}: { value: string; onChange: (slug: string) => void }) {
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
      label="Servicio"
      isLoading={isLoading}
      selectedKeys={value ? new Set([value]) : new Set()}
      onSelectionChange={(keys) => {
        const k = Array.from(keys)[0] as string | undefined;
        onChange(k ?? "");
      }}
      aria-label="Servicio"
    >
      {services.map((s) => (
        <SelectItem key={s.slug} textValue={`${s.name} (${s.slug})`}>
          <div className="flex flex-col">
            <span className="text-sm">{s.name}</span>
            <span className="text-xs text-default-500">{s.slug}</span>
          </div>
        </SelectItem>
      ))}
    </Select>
  );
}

function FrontendProjectSingleSelect({
  value, onChange,
}: { value: string; onChange: (slug: string) => void }) {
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
      label="Frontend"
      isLoading={isLoading}
      selectedKeys={value ? new Set([value]) : new Set()}
      onSelectionChange={(keys) => {
        const k = Array.from(keys)[0] as string | undefined;
        onChange(k ?? "");
      }}
      aria-label="Frontend"
    >
      {projects.map((p) => (
        <SelectItem key={p.slug} textValue={`${p.name} (${p.slug})`}>
          <div className="flex flex-col">
            <span className="text-sm">{p.name}</span>
            <span className="text-xs text-default-500">{p.slug}</span>
          </div>
        </SelectItem>
      ))}
    </Select>
  );
}
