import { Button } from "@heroui/button";
import { Input } from "@heroui/input";
import { Select, SelectItem } from "@heroui/select";
import { Tooltip } from "@heroui/tooltip";
import { useEffect, useState } from "react";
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

/** Filtros de Notas. Búsqueda unificada con selector ID/Contenido (paridad
 *  con /plans) + prioridad + reset. Cuando hay `id` activo, el resto queda
 *  bloqueado con Tooltip explicativo. Grid 4/8/12 (CLAUDE.md regla 22). */
export function NotesFilters({
  filters, onPatch, onReset,
}: NotesFiltersProps) {
  const showReset = hasActiveFilters(filters);
  const idLocked = filters.id !== "";

  // Modo del input combinado: ID (salto directo, numérico) o Contenido
  // (búsqueda full-text del body). Default 'id' — paridad con /plans, el
  // panel se usa principalmente con deep-links a notas puntuales. Se
  // reconcilia con la URL: si entra un `q` sin `id`, forzamos el modo a 'q'.
  const [searchMode, setSearchMode] = useState<SearchMode>(
    filters.q && !filters.id ? "q" : "id",
  );
  useEffect(() => {
    if (filters.id && searchMode !== "id") setSearchMode("id");
    else if (filters.q && !filters.id && searchMode !== "q") setSearchMode("q");
  }, [filters.id, filters.q, searchMode]);

  const handleChangeMode = (mode: SearchMode) => {
    if (mode === searchMode) return;
    setSearchMode(mode);
    // Cambiar de modo limpia ambos campos: el valor previo no aplica al
    // nuevo criterio (un ID numérico no tiene sentido como búsqueda por
    // contenido y viceversa).
    onPatch({ id: "", q: "" });
  };

  const searchValue = searchMode === "id" ? filters.id : filters.q;
  const hasSearchValue = searchValue !== "";
  const handleChangeSearch = (v: string) => {
    if (searchMode === "id") onPatch({ id: v.replace(/\D/g, ""), q: "" });
    else onPatch({ q: v, id: "" });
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
              onChange={handleChangeMode}
              labels={{ id: "ID", q: "Contenido" }}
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
          placeholder={searchMode === "id"
            ? "ID exacto (ej. 1409)"
            : "Buscar notas por contenido"}
          inputMode={searchMode === "id" ? "numeric" : "text"}
          aria-label={searchMode === "id"
            ? "Salto directo por ID de nota"
            : "Buscar notas por contenido"}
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

      <Tooltip content={idLocked ? LOCK_TOOLTIP : ""} isDisabled={!idLocked}>
        <div className="col-span-2 md:col-span-2 xl:col-span-2">
          <SelectPrioridad
            value={filters.priority}
            onChange={(p) => onPatch({ priority: p })}
            includeNone
            noneLabel="Todas"
            labelPlacement="outside"
            ariaLabel="Filtrar por prioridad"
            isDisabled={idLocked}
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
