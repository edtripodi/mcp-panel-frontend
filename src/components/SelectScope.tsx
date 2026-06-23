import { Input } from "@heroui/input";
import { Select, SelectItem } from "@heroui/select";
import { mcp } from "../api/managementClient";
import { SCOPE_TYPE_LABELS } from "../api/labels";
import type {
  FrontendProjectLite, ScopeType, ServiceLite,
} from "../api/types";
import { VALID_SCOPE_TYPES } from "../api/types";
import { Selector } from "./Selector";

export interface SelectScopeProps {
  scopeType: ScopeType | "";
  scopeId: string;
  onChange: (next: { scope_type: ScopeType | ""; scope_id: string }) => void;
  /** Si true, incluye opción "Todos" en el select de type (para filtros).
   *  Default true. Pasá false en forms donde scope_type es required. */
  includeNone?: boolean;
  noneLabel?: string;
  /** Label del select de scope_type. */
  label?: string;
  isRequired?: boolean;
}

/** Selector estandarizado de scope_type + scope_id. Single-value. Para
 *  `service` y `frontend_project` muestra el catálogo en cascada; para
 *  `cross` permite input libre; `global` fija `scope_id="*"`.
 *
 *  El select de scope_type se mantiene "a mano" (no usa Selector) porque
 *  los items son string-enum y no aportaba simplificar. Los sub-pickers
 *  catálogo sí pasan por Selector. */
export function SelectScope({
  scopeType, scopeId, onChange,
  includeNone = true,
  noneLabel = "Todos",
  label = "Scope",
  isRequired = false,
}: SelectScopeProps) {
  return (
    <div className="space-y-3 w-full">
      <Select
        size="sm"
        variant="bordered"
        label={label}
        isRequired={isRequired}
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
        aria-label={label}
      >
        <>
          {includeNone && <SelectItem key="">{noneLabel}</SelectItem>}
          {VALID_SCOPE_TYPES.map((s) => (
            <SelectItem key={s} textValue={SCOPE_TYPE_LABELS[s].label}>
              {SCOPE_TYPE_LABELS[s].label}
            </SelectItem>
          ))}
        </>
      </Select>

      {scopeType === "service" && (
        <Selector<ServiceLite>
          query={{
            key: ["getListarServicesPicker"],
            fn: async () => (
              await mcp.get<ServiceLite[]>("/api/management/services")
            ).data,
            staleTime: 60_000,
          }}
          getKey={(s) => s.slug}
          getPrimary={(s) => s.name}
          getSecondary={(s) => s.slug}
          getSearchText={(s) => `${s.name} (${s.slug})`}
          value={scopeId}
          onChange={(v) => onChange({ scope_type: "service", scope_id: v })}
          label="Servicio"
          isRequired={isRequired}
          ariaLabel="Servicio"
        />
      )}
      {scopeType === "frontend_project" && (
        <Selector<FrontendProjectLite>
          query={{
            key: ["getListarFrontendProjectsPicker"],
            fn: async () => (
              await mcp.get<FrontendProjectLite[]>(
                "/api/management/frontend_projects",
              )
            ).data,
            staleTime: 60_000,
          }}
          getKey={(p) => p.slug}
          getPrimary={(p) => p.name}
          getSecondary={(p) => p.slug}
          getSearchText={(p) => `${p.name} (${p.slug})`}
          value={scopeId}
          onChange={(v) =>
            onChange({ scope_type: "frontend_project", scope_id: v })}
          label="Frontend"
          isRequired={isRequired}
          ariaLabel="Frontend"
        />
      )}
      {scopeType === "cross" && (
        <Input
          size="sm"
          variant="bordered"
          label="ID cross-stack"
          placeholder="ej. rendiciones-payments"
          isRequired={isRequired}
          value={scopeId}
          onValueChange={(v) => onChange({ scope_type: "cross", scope_id: v })}
        />
      )}
    </div>
  );
}
