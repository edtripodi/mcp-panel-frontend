import { Autocomplete, AutocompleteItem } from "@heroui/autocomplete";
import { Input } from "@heroui/input";
import { useQuery } from "@tanstack/react-query";
import {
  PLAN_KIND_LABELS, PLAN_STATUS_LABELS, scopeTypeLabel,
} from "../api/labels";
import { mcp } from "../api/managementClient";
import type { Grant, LocalDev, PlanLite } from "../api/types";

export interface SelectTargetIdProps {
  /** target_type seleccionado externamente. Si vacío, render disabled. */
  targetType: string;
  /** ID stringified. Vacío = sin selección. */
  value: string;
  onChange: (value: string) => void;
  label?: string;
  description?: string;
  isDisabled?: boolean;
}

/** Selector contextual del target_id de un audit entry. Render varía
 *  según `targetType` para evitar pedirle al usuario un ID numérico
 *  pelado:
 *
 *   - dev → Autocomplete sobre /devs (display = nombre + email).
 *   - plan → Autocomplete sobre /plans (display = #id + título).
 *   - grant → Autocomplete sobre /grants (display = capability + scope).
 *   - team_role / membership → fallback a Input numérico (no hay un
 *     lookup limpio id↔nombre desde el catálogo público hoy).
 *
 *  En todos los casos el valor exportado es el id stringified (lo que
 *  espera el endpoint `/audit?target_id=...`). */
export function SelectTargetId({
  targetType, value, onChange,
  label = "Target",
  description,
  isDisabled = false,
}: SelectTargetIdProps) {
  if (!targetType) {
    return (
      <Input
        size="sm"
        variant="bordered"
        label={label}
        value=""
        isDisabled
        description="Elegí primero un target type."
      />
    );
  }

  if (targetType === "dev") {
    return (
      <DevByIdPicker
        value={value}
        onChange={onChange}
        label={label}
        description={description}
        isDisabled={isDisabled}
      />
    );
  }

  if (targetType === "plan") {
    return (
      <PlanByIdPicker
        value={value}
        onChange={onChange}
        label={label}
        description={description}
        isDisabled={isDisabled}
      />
    );
  }

  if (targetType === "grant") {
    return (
      <GrantByIdPicker
        value={value}
        onChange={onChange}
        label={label}
        description={description}
        isDisabled={isDisabled}
      />
    );
  }

  // team_role / membership / desconocido → fallback.
  return (
    <Input
      size="sm"
      variant="bordered"
      label={label}
      value={value}
      onValueChange={onChange}
      isDisabled={isDisabled}
      placeholder="ej. 42"
      description={description ??
        "Tipo sin picker disponible — ingresá el ID numérico."}
    />
  );
}

// ---- Sub-pickers internos -------------------------------------------

interface SubPickerProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  description?: string;
  isDisabled?: boolean;
}

function DevByIdPicker({
  value, onChange, label, description, isDisabled,
}: SubPickerProps) {
  const { data, isLoading } = useQuery({
    queryKey: ["getListarDevsForTargetPicker"],
    queryFn: async () => (
      await mcp.get<LocalDev[]>("/api/management/devs",
        { params: { enabled: "true" } })
    ).data,
    staleTime: 5 * 60 * 1000,
  });
  const items = (data ?? []).filter(Boolean);

  return (
    <Autocomplete
      size="sm"
      variant="bordered"
      label={label}
      description={description}
      isLoading={isLoading}
      isVirtualized={false}
      isDisabled={isDisabled}
      defaultItems={items}
      selectedKey={value || null}
      onSelectionChange={(key) => onChange(key ? String(key) : "")}
      placeholder="Buscar dev por nombre o email…"
      aria-label={label}
    >
      {(d: LocalDev) => (
        <AutocompleteItem
          key={String(d.id)}
          textValue={`${d.name ?? d.email} (${d.email})`}
        >
          <div className="flex flex-col">
            <span className="text-sm">{d.name ?? "Dev sin nombre"}</span>
            <span className="text-xs text-default-500">{d.email}</span>
          </div>
        </AutocompleteItem>
      )}
    </Autocomplete>
  );
}

interface PlansListResponse {
  items?: PlanLite[];
  results?: PlanLite[];
}

function PlanByIdPicker({
  value, onChange, label, description, isDisabled,
}: SubPickerProps) {
  const { data, isLoading } = useQuery({
    queryKey: ["getListarPlansForTargetPicker"],
    queryFn: async () => {
      const raw = (await mcp.get<PlansListResponse | PlanLite[]>(
        "/api/management/plans", { params: { limit: 100 } },
      )).data;
      if (Array.isArray(raw)) return raw;
      return raw.items ?? raw.results ?? [];
    },
    staleTime: 60_000,
  });
  const items = (data ?? []).filter(Boolean);

  return (
    <Autocomplete
      size="sm"
      variant="bordered"
      label={label}
      description={description}
      isLoading={isLoading}
      isVirtualized={false}
      isDisabled={isDisabled}
      defaultItems={items}
      selectedKey={value || null}
      onSelectionChange={(key) => onChange(key ? String(key) : "")}
      placeholder="Buscar plan por título…"
      aria-label={label}
    >
      {(p: PlanLite) => (
        <AutocompleteItem
          key={String(p.id)}
          textValue={`#${p.id} ${p.title}`}
        >
          <div className="flex flex-col">
            <span className="text-sm">#{p.id} · {p.title}</span>
            <span className="text-xs text-default-500">
              {PLAN_KIND_LABELS[p.kind] ?? p.kind} ·{" "}
              {PLAN_STATUS_LABELS[p.status] ?? p.status} ·{" "}
              {p.scope_type}:{p.scope_id}
            </span>
          </div>
        </AutocompleteItem>
      )}
    </Autocomplete>
  );
}

function GrantByIdPicker({
  value, onChange, label, description, isDisabled,
}: SubPickerProps) {
  // Sin filtros: el endpoint devuelve los grants visibles al caller (los
  // suyos + los de scopes con MANAGE_GRANTS si admin). Incluimos
  // expirados para que el picker matchee audit entries históricos.
  const { data, isLoading } = useQuery({
    queryKey: ["getListarGrantsForTargetPicker"],
    queryFn: async () => (
      await mcp.get<Grant[]>("/api/management/grants",
        { params: { include_expired: "true" } })
    ).data,
    staleTime: 60_000,
  });
  const items = (data ?? []).filter(Boolean);

  return (
    <Autocomplete
      size="sm"
      variant="bordered"
      label={label}
      description={description}
      isLoading={isLoading}
      isVirtualized={false}
      isDisabled={isDisabled}
      defaultItems={items}
      selectedKey={value || null}
      onSelectionChange={(key) => onChange(key ? String(key) : "")}
      placeholder="Buscar grant por capability o dev…"
      aria-label={label}
    >
      {(g: Grant) => (
        <AutocompleteItem
          key={String(g.id)}
          textValue={`#${g.id} ${g.capability} @ ${g.scope_type}:${g.scope_id}`}
        >
          <div className="flex flex-col">
            <span className="text-sm">
              #{g.id} · {g.capability}
            </span>
            <span className="text-xs text-default-500">
              {scopeTypeLabel(g.scope_type)}: {g.scope_id}
              {g.dev ? ` · ${g.dev.email}` : ""}
            </span>
          </div>
        </AutocompleteItem>
      )}
    </Autocomplete>
  );
}
