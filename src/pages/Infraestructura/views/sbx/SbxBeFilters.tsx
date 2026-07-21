import { Button } from "@heroui/button";
import { Checkbox } from "@heroui/checkbox";
import { Input } from "@heroui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@heroui/popover";
import { Filter, RefreshCw, Search, X } from "lucide-react";
import { useEffect, useState } from "react";

interface Props {
  /** URL-committed search string. `inputText` local se sincroniza con esto. */
  q: string;
  svcStack: string;
  leased: boolean;
  isRefreshing: boolean;
  onCommitSearch: (q: string) => void;
  onSetSvcStack: (stack: string) => void;
  onSetLeased: (leased: boolean) => void;
  onReset: () => void;
  onRefresh: () => void;
}

/** Filtros de col 1 en Sbx/BE. Peculiaridad #5 aplicada: el `<Input>` de
 *  búsqueda usa `inputText` local + commit en Enter/blur para evitar la
 *  pérdida de caracteres bajo tipeo rápido. `svc_stack` (renombrado del
 *  legacy `stack`) va en el popover. */
export function SbxBeFilters({
  q,
  svcStack,
  leased,
  isRefreshing,
  onCommitSearch,
  onSetSvcStack,
  onSetLeased,
  onReset,
  onRefresh,
}: Props) {
  const [inputText, setInputText] = useState(q);
  useEffect(() => {
    setInputText(q);
  }, [q]);

  const commit = () => {
    if (inputText !== q) onCommitSearch(inputText);
  };

  const advancedCount = svcStack ? 1 : 0;
  const anyActive = advancedCount > 0 || leased || q !== "";

  return (
    <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
      <Input
        size="sm"
        variant="bordered"
        placeholder="Buscar service"
        value={inputText}
        onValueChange={setInputText}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
        onBlur={commit}
        startContent={<Search size={14} className="text-default-400" />}
        isClearable
        onClear={() => {
          setInputText("");
          onCommitSearch("");
        }}
        className="flex-1 min-w-[220px]"
      />
      <Popover placement="bottom-end">
        <PopoverTrigger>
          <Button
            size="sm"
            isIconOnly
            variant="light"
            aria-label="Filtros avanzados"
          >
            <span className="relative inline-flex">
              <Filter size={16} />
              {advancedCount > 0 && (
                <span
                  aria-hidden
                  className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-primary"
                />
              )}
            </span>
          </Button>
        </PopoverTrigger>
        <PopoverContent className="p-3 min-w-[240px]">
          <div className="flex flex-col gap-2 w-full">
            <p className="text-xs uppercase text-default-500 font-semibold tracking-wide">
              Stack
            </p>
            <Input
              size="sm"
              variant="bordered"
              placeholder="ej: django, react (opcional)"
              value={svcStack}
              onValueChange={onSetSvcStack}
              isClearable
              onClear={() => onSetSvcStack("")}
            />
          </div>
        </PopoverContent>
      </Popover>
      <Checkbox
        size="sm"
        isSelected={leased}
        onValueChange={onSetLeased}
      >
        Sólo con lease
      </Checkbox>
      {anyActive && (
        <Button
          size="sm"
          variant="light"
          startContent={<X size={14} />}
          onPress={onReset}
        >
          Limpiar
        </Button>
      )}
      <Button
        size="sm"
        variant="flat"
        startContent={<RefreshCw size={16} />}
        isLoading={isRefreshing}
        onPress={onRefresh}
      >
        Refrescar
      </Button>
    </div>
  );
}
