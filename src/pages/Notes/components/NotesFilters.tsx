import { Button } from "@heroui/button";
import { Input } from "@heroui/input";
import { Search, X } from "lucide-react";
import { SelectPrioridad } from "../../../components/SelectPrioridad";
import {
  hasActiveFilters, type NotesFilters,
} from "../types/filters";

export interface NotesFiltersProps {
  filters: NotesFilters;
  onPatch: (patch: Partial<NotesFilters>) => void;
  onReset: () => void;
}

/** Filtros de Notas. Más simples que Plans: búsqueda + prioridad + reset.
 *  Grid 4/8/12 (CLAUDE.md regla 22). */
export function NotesFilters({
  filters, onPatch, onReset,
}: NotesFiltersProps) {
  const showReset = hasActiveFilters(filters);

  return (
    <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6 items-end">
      <div className="col-span-4 md:col-span-4 xl:col-span-7">
        <Input
          size="sm"
          variant="bordered"
          startContent={<Search size={14} className="text-default-400" />}
          placeholder="Buscar por contenido"
          value={filters.q}
          onValueChange={(v) => onPatch({ q: v })}
          aria-label="Buscar notas por contenido"
        />
      </div>

      <div className="col-span-4 md:col-span-3 xl:col-span-3">
        <SelectPrioridad
          value={filters.priority}
          onChange={(p) => onPatch({ priority: p })}
          includeNone
          noneLabel="Todas"
          ariaLabel="Filtrar por prioridad"
        />
      </div>

      <div className="col-span-4 md:col-span-1 xl:col-span-2 flex justify-end">
        {showReset && (
          <Button
            size="sm"
            variant="light"
            color="default"
            startContent={<X size={14} />}
            onPress={onReset}
          >
            Limpiar
          </Button>
        )}
      </div>
    </div>
  );
}
