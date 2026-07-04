import { Autocomplete, AutocompleteItem } from "@heroui/autocomplete";
import { Chip } from "@heroui/chip";
import { Select, SelectItem } from "@heroui/select";
import { useQuery, type QueryKey } from "@tanstack/react-query";
import { ApiErrorMessage } from "./ApiErrorMessage";

/** Sentinela para representar "ninguna selección" en Autocomplete
 *  cuando `includeNone=true` — Autocomplete no acepta `key=""`. */
const NONE_KEY = "__none__";

interface BaseProps<T> {
  /** Extrae la clave estable del item. */
  getKey: (item: T) => string;
  /** Línea primaria (text-sm). También default de `textValue` cuando
   *  no se pasa `getSearchText`. */
  getPrimary: (item: T) => string;
  /** Línea secundaria opcional (text-xs text-default-500). */
  getSecondary?: (item: T) => string | null | undefined;
  /** Texto de búsqueda para Autocomplete (default: getPrimary). */
  getSearchText?: (item: T) => string;

  /** Si true (default heurístico: items > 15) usa Autocomplete; si false,
   *  Select. Ignorado en multi mode (siempre Select). */
  searchable?: boolean;

  /** Si true, prepend un item "ninguna selección" (filtros opcionales).
   *  Sin efecto en multi mode (usá value=[] para "ninguna"). */
  includeNone?: boolean;
  noneLabel?: string;

  label?: string;
  /** Ubicación del label. `"outside"` deja el label arriba del field y evita
   *  que HeroUI infle la altura con el floating label — necesario cuando el
   *  Selector convive con `<Input>` sin label en una misma fila. */
  labelPlacement?: "inside" | "outside" | "outside-left";
  description?: string;
  placeholder?: string;
  isRequired?: boolean;
  isDisabled?: boolean;
  ariaLabel?: string;
  /** Force loading state. Útil para wrappers que ya manejan el fetch
   *  con un hook externo y usan `items` mode (ej. SelectCapability). */
  isLoading?: boolean;
  /** Force error state. Mismo caso. */
  error?: unknown;
}

interface ItemsMode<T> {
  items: T[];
  query?: never;
}

interface QueryMode<T> {
  query: {
    key: QueryKey;
    fn: () => Promise<T[]>;
    staleTime?: number;
    enabled?: boolean;
  };
  items?: never;
}

interface SingleProps<T> {
  multi?: false;
  /** Clave del item seleccionado. "" = sin selección. */
  value: string;
  onChange: (value: string, item: T | null) => void;
}

interface MultiProps<T> {
  /** Activa multi-select. Render fuerza `Select` con `selectionMode=multiple`
   *  + chips (HeroUI multi Autocomplete está fuera del patrón del proyecto). */
  multi: true;
  /** Claves seleccionadas. */
  value: string[];
  onChange: (value: string[], items: T[]) => void;
  /** Texto del chip individual. Default: getPrimary(item). */
  renderChip?: (item: T) => string;
}

type SelectionMode<T> = SingleProps<T> | MultiProps<T>;

export type SelectorProps<T extends object> =
  & BaseProps<T>
  & (ItemsMode<T> | QueryMode<T>)
  & SelectionMode<T>;

/** Selector genérico agnóstico al dominio. Centraliza:
 *  - Defaults HeroUI (`size="sm"`, `variant="bordered"`).
 *  - `isVirtualized={false}` para Autocomplete (CLAUDE.md regla 24).
 *  - Conversión `value: string ↔ Set<string>`.
 *  - Render de item en dos líneas (primary/secondary).
 *  - `includeNone` con hack `NONE_KEY` para Autocomplete.
 *  - Render inline de `ApiErrorMessage` cuando query falla.
 *  - Single (default) o multi (`multi: true`) con chips. */
export function Selector<T extends object>(props: SelectorProps<T>) {
  const { base, selection } = splitProps(props);
  if (props.query) {
    return (
      <SelectorQuery<T>
        base={base}
        selection={selection}
        query={props.query}
      />
    );
  }
  return (
    <SelectorView<T>
      base={base}
      selection={selection}
      items={props.items ?? []}
    />
  );
}

function SelectorQuery<T extends object>({
  base, selection, query,
}: {
  base: BaseProps<T>;
  selection: SelectionMode<T>;
  query: QueryMode<T>["query"];
}) {
  const { data, isLoading, error } = useQuery({
    queryKey: query.key,
    queryFn: query.fn,
    staleTime: query.staleTime,
    enabled: query.enabled,
  });
  return (
    <SelectorView<T>
      base={{
        ...base,
        isLoading: base.isLoading || isLoading,
        error: base.error ?? error,
      }}
      selection={selection}
      items={data ?? []}
    />
  );
}

function splitProps<T extends object>(p: SelectorProps<T>): {
  base: BaseProps<T>;
  selection: SelectionMode<T>;
} {
  // Discriminamos manualmente porque TS no narrowea uniones a través
  // de spreads.
  const base: BaseProps<T> = {
    getKey: p.getKey,
    getPrimary: p.getPrimary,
    getSecondary: p.getSecondary,
    getSearchText: p.getSearchText,
    searchable: p.searchable,
    includeNone: p.includeNone,
    noneLabel: p.noneLabel,
    label: p.label,
    labelPlacement: p.labelPlacement,
    description: p.description,
    placeholder: p.placeholder,
    isRequired: p.isRequired,
    isDisabled: p.isDisabled,
    ariaLabel: p.ariaLabel,
    isLoading: p.isLoading,
    error: p.error,
  };
  const selection: SelectionMode<T> = p.multi
    ? { multi: true, value: p.value, onChange: p.onChange,
        renderChip: p.renderChip }
    : { multi: false, value: p.value, onChange: p.onChange };
  return { base, selection };
}

function SelectorView<T extends object>({
  base, selection, items,
}: {
  base: BaseProps<T>;
  selection: SelectionMode<T>;
  items: T[];
}) {
  const {
    getKey, getPrimary, getSecondary, getSearchText,
    searchable,
    includeNone = false, noneLabel = "Todos",
    label, labelPlacement, description, placeholder,
    isRequired = false, isDisabled = false, ariaLabel,
    isLoading = false, error = null,
  } = base;

  const safeItems = items.filter(Boolean as unknown as (v: T) => boolean);

  const findItemByKey = (k: string): T | null => {
    if (!k) return null;
    return safeItems.find((it) => getKey(it) === k) ?? null;
  };

  const ariaLabelEff = ariaLabel ?? label ?? "Selector";

  const errorNode = error
    ? <ApiErrorMessage error={error} variant="inline" />
    : null;

  const renderItemContent = (it: T) => {
    const primary = getPrimary(it);
    const secondary = getSecondary?.(it);
    return secondary
      ? (
        <div className="flex flex-col">
          <span className="text-sm">{primary}</span>
          <span className="text-xs text-default-500">{secondary}</span>
        </div>
      )
      : primary;
  };
  const textValueOf = (it: T) => getSearchText?.(it) ?? getPrimary(it);

  if (selection.multi) {
    const { value, onChange, renderChip } = selection;
    const labelOf = renderChip ?? getPrimary;
    return (
      <div className="space-y-1">
        <Select
          size="sm"
          variant="bordered"
          label={label}
          labelPlacement={labelPlacement}
          description={description}
          isLoading={isLoading}
          isRequired={isRequired}
          isDisabled={isDisabled}
          selectionMode="multiple"
          selectedKeys={new Set(value)}
          onSelectionChange={(keys) => {
            const next = Array.from(keys as Iterable<string>);
            const picked = next
              .map((k) => findItemByKey(k))
              .filter((x): x is T => x !== null);
            onChange(next, picked);
          }}
          renderValue={(rendered) => (
            <div className="flex flex-wrap gap-1">
              {rendered.map((it) => {
                const k = String(it.key);
                const match = findItemByKey(k);
                return (
                  <Chip key={k} size="sm" variant="flat">
                    {match ? labelOf(match) : k}
                  </Chip>
                );
              })}
            </div>
          )}
          aria-label={ariaLabelEff}
        >
          {safeItems.map((it) => (
            <SelectItem key={getKey(it)} textValue={textValueOf(it)}>
              {renderItemContent(it)}
            </SelectItem>
          ))}
        </Select>
        {errorNode}
      </div>
    );
  }

  const { value, onChange } = selection;
  const useSearchable = searchable ?? safeItems.length > 15;

  if (useSearchable) {
    const acItems: Array<T | { __none: true }> = includeNone
      ? [{ __none: true }, ...safeItems]
      : safeItems;
    const selectedKey = value || (includeNone ? NONE_KEY : null);

    return (
      <div className="space-y-1">
        <Autocomplete
          size="sm"
          variant="bordered"
          label={label}
          labelPlacement={labelPlacement}
          description={description}
          placeholder={placeholder}
          isLoading={isLoading}
          isRequired={isRequired}
          isDisabled={isDisabled}
          isVirtualized={false}
          defaultItems={acItems}
          selectedKey={selectedKey}
          onSelectionChange={(key) => {
            const raw = key ? String(key) : "";
            const next = raw === NONE_KEY ? "" : raw;
            onChange(next, findItemByKey(next));
          }}
          aria-label={ariaLabelEff}
        >
          {(it: T | { __none: true }) => {
            if ((it as { __none?: true }).__none) {
              return (
                <AutocompleteItem key={NONE_KEY} textValue={noneLabel}>
                  {noneLabel}
                </AutocompleteItem>
              );
            }
            const item = it as T;
            return (
              <AutocompleteItem
                key={getKey(item)}
                textValue={textValueOf(item)}
              >
                {renderItemContent(item)}
              </AutocompleteItem>
            );
          }}
        </Autocomplete>
        {errorNode}
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <Select
        size="sm"
        variant="bordered"
        label={label}
        labelPlacement={labelPlacement}
        description={description}
        isLoading={isLoading}
        isRequired={isRequired}
        isDisabled={isDisabled}
        selectedKeys={value ? new Set([value]) : new Set()}
        onSelectionChange={(keys) => {
          const k = (Array.from(keys)[0] as string | undefined) ?? "";
          onChange(k, findItemByKey(k));
        }}
        aria-label={ariaLabelEff}
      >
        <>
          {includeNone && <SelectItem key="">{noneLabel}</SelectItem>}
          {safeItems.map((it) => (
            <SelectItem key={getKey(it)} textValue={textValueOf(it)}>
              {renderItemContent(it)}
            </SelectItem>
          ))}
        </>
      </Select>
      {errorNode}
    </div>
  );
}
