import { Button } from "@heroui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@heroui/popover";
import { Switch } from "@heroui/switch";
import { Columns3 } from "lucide-react";
import {
  buildDefaultVisibility,
  type TableColumnSpec,
  type TableColumnVisibility,
} from "../lib/tableColumns";

export interface TableColumnsMenuProps<K extends string> {
  columns: ReadonlyArray<TableColumnSpec<K>>;
  value: TableColumnVisibility<K>;
  onChange: (next: TableColumnVisibility<K>) => void;
}

/** Botón "Columnas" que abre un popover con un switch por columna togglable.
 *  - Las columnas marcadas `alwaysVisible` se omiten del menú (no se pueden
 *    ocultar).
 *  - Muestra contador "visibles / totales" cuando hay al menos una oculta.
 *  - Acción "Restablecer" vuelve a los defaults declarados por la tabla. */
export function TableColumnsMenu<K extends string>({
  columns,
  value,
  onChange,
}: TableColumnsMenuProps<K>) {
  const toggleable = columns.filter((c) => !c.alwaysVisible);
  const visibleCount = toggleable.filter((c) => value[c.key]).length;
  const total = toggleable.length;
  const someHidden = visibleCount < total;

  const handleReset = () => onChange(buildDefaultVisibility(columns));

  return (
    <Popover placement="bottom-end" backdrop="opaque">
      <PopoverTrigger>
        <Button
          size="sm"
          variant="flat"
          color={someHidden ? "primary" : "default"}
          startContent={<Columns3 size={14} />}
        >
          Columnas{someHidden ? ` (${visibleCount}/${total})` : ""}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="p-3 w-60">
        <div className="flex flex-col gap-2 w-full">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-default-500 uppercase">
              Mostrar columnas
            </p>
            {someHidden && (
              <Button
                size="sm"
                variant="light"
                color="default"
                className="h-6 min-w-0 px-2"
                onPress={handleReset}
              >
                <span className="text-xs">Restablecer</span>
              </Button>
            )}
          </div>
          {toggleable.length === 0 ? (
            <p className="text-xs text-default-400">
              Esta tabla no tiene columnas configurables.
            </p>
          ) : (
            toggleable.map((col) => (
              <Switch
                key={col.key}
                size="sm"
                isSelected={!!value[col.key]}
                onValueChange={(v) =>
                  onChange({ ...value, [col.key]: v })
                }
              >
                <span className="text-xs">{col.label}</span>
              </Switch>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
