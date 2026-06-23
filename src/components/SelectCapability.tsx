import { useCapabilities, type CapabilityInfo } from "../api/capabilities";
import { Selector } from "./Selector";

export interface SelectCapabilityProps {
  /** Capability slug seleccionado. "" = sin selección. */
  value: string;
  onChange: (value: string) => void;
  /** Si true, prepend un item "Todas" (filtros). Default false — forms. */
  includeNone?: boolean;
  /** Texto de la opción "ninguna". Default "Todas". */
  noneLabel?: string;
  label?: string;
  description?: string;
  placeholder?: string;
  isRequired?: boolean;
  isDisabled?: boolean;
}

/** Selector estandarizado de Capability (catálogo cerrado del backend
 *  expuesto en `/api/management/capabilities`). Render rico con
 *  slug + descripción del catálogo.
 *
 *  Sigue el mismo contrato que SelectPrioridad / SelectState: includeNone
 *  para filtros (con "Todas") y isRequired para forms. */
export function SelectCapability({
  value, onChange,
  includeNone = false,
  noneLabel = "Todas",
  label = "Capability",
  description,
  placeholder = "Buscar capability…",
  isRequired = false,
  isDisabled = false,
}: SelectCapabilityProps) {
  const { data, isLoading } = useCapabilities();
  const sorted = (data ?? [])
    .filter(Boolean)
    .slice()
    .sort((a, b) => a.slug.localeCompare(b.slug));

  return (
    <Selector<CapabilityInfo>
      items={sorted}
      isLoading={isLoading}
      getKey={(c) => c.slug}
      getPrimary={(c) => c.slug}
      getSecondary={(c) => c.description}
      searchable
      value={value}
      onChange={onChange}
      includeNone={includeNone}
      noneLabel={noneLabel}
      label={label}
      description={description}
      placeholder={placeholder}
      isRequired={isRequired}
      isDisabled={isDisabled}
    />
  );
}
