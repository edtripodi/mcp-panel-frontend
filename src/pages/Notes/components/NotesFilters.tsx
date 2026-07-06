import { Button } from "@heroui/button";
import { Input } from "@heroui/input";
import { Select, SelectItem } from "@heroui/select";
import { Tooltip } from "@heroui/tooltip";
import { X } from "lucide-react";
import {
  SearchModeSelector, type SearchMode,
} from "../../../components/SearchModeSelector";
import { SelectPrioridad } from "../../../components/SelectPrioridad";
import {
  hasActiveFilters, NOTES_VIEW_LABELS, NOTES_VIEW_VALUES,
  type NotesFilters, type NotesView,
} from "../types/filters";

export interface NotesFiltersProps {
  filters: NotesFilters;
  onPatch: (patch: Partial<NotesFilters>) => void;
  onReset: () => void;
}

const LOCK_TOOLTIP = "Filtrando por ID exacto — los demás filtros no aplican";
// priority + búsqueda por Contenido (q) todavía no tienen param server-side en
// GET /notes (FR #1711 al BE). Hasta que exista, quedan deshabilitados: no
// filtramos client-side porque rompería la paginación server-side (regla 23).
const PENDING_BE_TOOLTIP = "Pendiente soporte del backend en /notes";

/** Filtros de Notas. Búsqueda unificada con selector ID/Contenido (paridad
 *  con /plans) + prioridad + reset. Cuando hay `id` activo, el resto queda
 *  bloqueado con Tooltip explicativo. Grid 4/8/12 (CLAUDE.md regla 22). */
export function NotesFilters({
  filters, onPatch, onReset,
}: NotesFiltersProps) {
  const showReset = hasActiveFilters(filters);
  const idLocked = filters.id !== "";

  // Input combinado: hoy solo modo ID (salto directo, numérico). El modo
  // Contenido (búsqueda full-text del body) queda deshabilitado hasta que el
  // BE exponga `q` server-side — filtrarlo client-side rompería la paginación
  // (regla 23). Se reactiva sumando "q" a `modes` cuando exista el contrato.
  const searchMode: SearchMode = "id";

  const searchValue = filters.id;
  const hasSearchValue = searchValue !== "";
  const handleChangeSearch = (v: string) => {
    onPatch({ id: v.replace(/\D/g, ""), q: "" });
  };
  const handleClearSearch = () => onPatch({ id: "", q: "" });

  return (
    <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6 items-end">
      {/* Búsqueda combinada — selector de criterio (ID / Contenido) en
          startContent + un único input. Cuando el modo es ID, el campo se
          comporta como salto directo y bloquea el resto de los filtros via
          idLocked. */}
      <div className="col-span-4 md:col-span-4 xl:col-span-7">
        <Input
          size="sm"
          variant="bordered"
          label=""
          startContent={
            <SearchModeSelector
              value={searchMode}
              onChange={() => { /* modo único (ID) hasta que el BE exponga q */ }}
              labels={{ id: "ID" }}
              modes={["id"]}
            />
          }
          endContent={hasSearchValue ? (
            <button
              type="button"
              aria-label="Limpiar búsqueda"
              onClick={handleClearSearch}
              className="text-default-400 hover:text-foreground"
            >
              <X size={14} />
            </button>
          ) : undefined}
          value={searchValue}
          onValueChange={handleChangeSearch}
          placeholder="ID exacto (ej. 1409)"
          inputMode="numeric"
          aria-label="Salto directo por ID de nota"
          color={idLocked ? "primary" : "default"}
        />
      </div>

      <Tooltip content={idLocked ? LOCK_TOOLTIP : ""} isDisabled={!idLocked}>
        <div className="col-span-2 md:col-span-2 xl:col-span-2">
          <Select
            size="sm"
            variant="bordered"
            label="Estado"
            labelPlacement="outside"
            selectedKeys={new Set([filters.view])}
            onSelectionChange={(keys) => {
              const next = Array.from(keys)[0] as NotesView | undefined;
              if (next) onPatch({ view: next });
            }}
            aria-label="Filtrar por estado"
            isDisabled={idLocked}
          >
            {NOTES_VIEW_VALUES.map((v) => (
              <SelectItem key={v}>{NOTES_VIEW_LABELS[v]}</SelectItem>
            ))}
          </Select>
        </div>
      </Tooltip>

      <Tooltip content={idLocked ? LOCK_TOOLTIP : PENDING_BE_TOOLTIP}>
        <div className="col-span-2 md:col-span-2 xl:col-span-2">
          <SelectPrioridad
            value={filters.priority}
            onChange={(p) => onPatch({ priority: p })}
            includeNone
            noneLabel="Todas"
            labelPlacement="outside"
            ariaLabel="Filtrar por prioridad (pendiente soporte backend)"
            isDisabled
          />
        </div>
      </Tooltip>

      <div className="col-span-4 md:col-span-8 xl:col-span-1 flex justify-end">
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
