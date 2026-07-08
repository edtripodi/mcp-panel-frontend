import { Button } from "@heroui/button";
import { Input } from "@heroui/input";
import { Boxes, Layout as LayoutIcon, RotateCcw, Search } from "lucide-react";
import { useEffect, useState } from "react";
import {
  EMPTY_CATALOG_FILTERS,
  hasActiveCatalogFilters,
  type CatalogFiltersState,
  type CatalogKind,
} from "../types/filters";

export interface CatalogFiltersProps {
  filters: CatalogFiltersState;
  onPatch: (patch: Partial<CatalogFiltersState>) => void;
  onReset: () => void;
}

interface KindTab {
  key: CatalogKind;
  label: string;
  Icon: typeof Boxes;
}

const TABS: KindTab[] = [
  { key: "service", label: "Services", Icon: Boxes },
  { key: "frontend_project", label: "Frontend Projects", Icon: LayoutIcon },
];

export function CatalogFilters({
  filters,
  onPatch,
  onReset,
}: CatalogFiltersProps) {
  const active = hasActiveCatalogFilters(filters)
    || filters.kind !== EMPTY_CATALOG_FILTERS.kind;

  // Estado local del input (evita pérdida de caracteres bajo tipeo rápido —
  // pipeline URL→useSearchParams→re-render come chars cuando el <Input>
  // controlado reconcilía DOM a un value prop stale). Se commitea a la URL
  // con Enter o al blur. Sincroniza con la URL en cambios externos (reset,
  // browser back, deep link).
  const [inputText, setInputText] = useState<string>(filters.search);
  useEffect(() => {
    setInputText(filters.search);
  }, [filters.search]);
  const commitSearch = () => {
    if (inputText !== filters.search) onPatch({ search: inputText });
  };
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitSearch();
    }
  };
  const isDirty = inputText !== filters.search;

  return (
    <div className="flex flex-col gap-3">
      <nav role="tablist" className="flex flex-wrap gap-1 border-b border-divider">
        {TABS.map(({ key, label, Icon }) => {
          const isActive = filters.kind === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onPatch({ kind: key })}
              className={
                "min-h-11 px-3 text-sm transition border-b-2 flex items-center gap-2 " + (
                  isActive
                    ? "border-primary text-primary font-medium"
                    : "border-transparent text-default-500 hover:text-foreground"
                )
              }
            >
              <Icon size={16} />
              {label}
            </button>
          );
        })}
      </nav>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Input
          size="sm"
          variant="bordered"
          placeholder="Buscar por slug, nombre o stack… — Enter para aplicar"
          startContent={<Search size={14} className="text-default-400" />}
          value={inputText}
          onValueChange={setInputText}
          onKeyDown={handleKeyDown}
          onBlur={commitSearch}
          className="max-w-md w-full"
          aria-label="Filtro de búsqueda en catálogo"
          description={isDirty
            ? "Enter o click afuera para aplicar la búsqueda"
            : undefined}
          color={isDirty ? "warning" : "default"}
        />
        <Button
          size="sm"
          variant="light"
          startContent={<RotateCcw size={14} />}
          isDisabled={!active}
          onPress={onReset}
        >
          Limpiar filtros
        </Button>
      </div>
    </div>
  );
}
