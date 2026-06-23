import { Autocomplete, AutocompleteItem } from "@heroui/autocomplete";
import { useCapabilities, type CapabilityInfo } from "../api/capabilities";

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

const NONE_KEY = "__none__";

/** Selector estandarizado de Capability (catálogo cerrado del backend
 *  expuesto en `/api/management/capabilities`). Render rico con
 *  slug + descripción del catálogo.
 *
 *  Sigue el mismo contrato que SelectPrioridad / SelectState: includeNone
 *  para filtros (con "Todas") y isRequired para forms.
 *
 *  CLAUDE.md regla 24: `isVirtualized={false}` porque los items tienen
 *  description y la virtualización las descalibra. */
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

  // Para "Todas" usamos un slug-sentinela porque Autocomplete no aceptaría
  // key="". Mapeamos NONE_KEY ⇄ "" en los handlers.
  const items: CapabilityInfo[] = includeNone
    ? [{ slug: NONE_KEY, description: noneLabel }, ...sorted]
    : sorted;

  const selectedKey = value
    ? value
    : (includeNone ? NONE_KEY : null);

  return (
    <Autocomplete
      size="sm"
      variant="bordered"
      label={label}
      description={description}
      placeholder={placeholder}
      isLoading={isLoading}
      isVirtualized={false}
      isRequired={isRequired}
      isDisabled={isDisabled}
      defaultItems={items}
      selectedKey={selectedKey}
      onSelectionChange={(key) => {
        const raw = key ? String(key) : "";
        onChange(raw === NONE_KEY ? "" : raw);
      }}
      aria-label={label}
    >
      {(c: CapabilityInfo) => {
        const isNone = c.slug === NONE_KEY;
        return (
          <AutocompleteItem
            key={c.slug}
            textValue={isNone ? noneLabel : c.slug}
          >
            <div className="flex flex-col">
              <span className="text-sm">
                {isNone ? noneLabel : c.slug}
              </span>
              {!isNone && c.description && (
                <span className="text-xs text-default-500">
                  {c.description}
                </span>
              )}
            </div>
          </AutocompleteItem>
        );
      }}
    </Autocomplete>
  );
}
