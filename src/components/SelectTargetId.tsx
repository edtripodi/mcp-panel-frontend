import { Input } from "@heroui/input";
import {
  PLAN_KIND_LABELS, PLAN_STATUS_LABELS, scopeTypeLabel,
} from "../api/labels";
import { mcp } from "../api/managementClient";
import type { Grant, LocalDev, PlanLite } from "../api/types";
import { Selector } from "./Selector";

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

interface PlansListResponse {
  items?: PlanLite[];
  results?: PlanLite[];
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
      <Selector<LocalDev>
        query={{
          key: ["getListarDevsForTargetPicker"],
          fn: async () => (
            await mcp.get<LocalDev[]>("/api/management/devs",
              { params: { enabled: "true" } })
          ).data,
          staleTime: 5 * 60 * 1000,
        }}
        getKey={(d) => String(d.id)}
        getPrimary={(d) => d.name ?? "Dev sin nombre"}
        getSecondary={(d) => d.email}
        getSearchText={(d) => `${d.name ?? d.email} (${d.email})`}
        value={value}
        onChange={onChange}
        label={label}
        description={description}
        placeholder="Buscar dev por nombre o email…"
        isDisabled={isDisabled}
      />
    );
  }

  if (targetType === "plan") {
    return (
      <Selector<PlanLite>
        query={{
          key: ["getListarPlansForTargetPicker"],
          fn: async () => {
            const raw = (await mcp.get<PlansListResponse | PlanLite[]>(
              "/api/management/plans", { params: { limit: 100 } },
            )).data;
            if (Array.isArray(raw)) return raw;
            return raw.items ?? raw.results ?? [];
          },
          staleTime: 60_000,
        }}
        getKey={(p) => String(p.id)}
        getPrimary={(p) => `#${p.id} · ${p.title}`}
        getSecondary={(p) =>
          `${PLAN_KIND_LABELS[p.kind] ?? p.kind} · `
          + `${PLAN_STATUS_LABELS[p.status] ?? p.status} · `
          + `${p.scope_type}:${p.scope_id}`
        }
        getSearchText={(p) => `#${p.id} ${p.title}`}
        value={value}
        onChange={onChange}
        label={label}
        description={description}
        placeholder="Buscar plan por título…"
        isDisabled={isDisabled}
      />
    );
  }

  if (targetType === "grant") {
    return (
      <Selector<Grant>
        // Sin filtros: el endpoint devuelve los grants visibles al caller
        // (suyos + los de scopes con MANAGE_GRANTS si admin). Incluimos
        // expirados para matchear audit entries históricos.
        query={{
          key: ["getListarGrantsForTargetPicker"],
          fn: async () => (
            await mcp.get<Grant[]>("/api/management/grants",
              { params: { include_expired: "true" } })
          ).data,
          staleTime: 60_000,
        }}
        getKey={(g) => String(g.id)}
        getPrimary={(g) => `#${g.id} · ${g.capability}`}
        getSecondary={(g) =>
          `${scopeTypeLabel(g.scope_type)}: ${g.scope_id}`
          + (g.dev ? ` · ${g.dev.email}` : "")
        }
        getSearchText={(g) =>
          `#${g.id} ${g.capability} @ ${g.scope_type}:${g.scope_id}`
        }
        value={value}
        onChange={onChange}
        label={label}
        description={description}
        placeholder="Buscar grant por capability o dev…"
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
