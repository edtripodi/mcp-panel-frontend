import { Button } from "@heroui/button";
import { Input } from "@heroui/input";
import { Tooltip } from "@heroui/tooltip";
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

const LOCK_TOOLTIP = "Filtrando por ID exacto — los demás filtros no aplican";

/** Filtros de Notas. Más simples que Plans: ID (#1409), búsqueda +
 *  prioridad + reset. Cuando hay `id` activo, el resto queda bloqueado
 *  con Tooltip explicativo. Grid 4/8/12 (CLAUDE.md regla 22). */
export function NotesFilters({
  filters, onPatch, onReset,
}: NotesFiltersProps) {
  const showReset = hasActiveFilters(filters);
  const idLocked = filters.id !== "";

  return (
    <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6 items-end">
      <div className="col-span-2 md:col-span-2 xl:col-span-2">
        <Input
          size="sm"
          variant="bordered"
          label=""
          startContent={
            <span className="text-default-500 text-sm select-none">#</span>
          }
          endContent={idLocked ? (
            <button
              type="button"
              aria-label="Limpiar filtro de ID"
              onClick={() => onPatch({ id: "" })}
              className="text-default-400 hover:text-foreground"
            >
              <X size={14} />
            </button>
          ) : undefined}
          value={filters.id}
          onValueChange={(v) => onPatch({ id: v.replace(/\D/g, "") })}
          placeholder="ID"
          inputMode="numeric"
          aria-label="Salto directo por ID de nota"
          color={idLocked ? "primary" : "default"}
        />
      </div>

      <Tooltip content={idLocked ? LOCK_TOOLTIP : ""} isDisabled={!idLocked}>
        <div className="col-span-2 md:col-span-3 xl:col-span-5">
          <Input
            size="sm"
            variant="bordered"
            startContent={<Search size={14} className="text-default-400" />}
            placeholder="Buscar por contenido"
            value={filters.q}
            onValueChange={(v) => onPatch({ q: v })}
            aria-label="Buscar notas por contenido"
            isDisabled={idLocked}
          />
        </div>
      </Tooltip>

      <Tooltip content={idLocked ? LOCK_TOOLTIP : ""} isDisabled={!idLocked}>
        <div className="col-span-4 md:col-span-2 xl:col-span-3">
          <SelectPrioridad
            value={filters.priority}
            onChange={(p) => onPatch({ priority: p })}
            includeNone
            noneLabel="Todas"
            ariaLabel="Filtrar por prioridad"
            isDisabled={idLocked}
          />
        </div>
      </Tooltip>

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
