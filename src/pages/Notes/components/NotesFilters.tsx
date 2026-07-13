import { Button } from "@heroui/button";
import { Input } from "@heroui/input";
import { Select, SelectItem } from "@heroui/select";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { AppTooltip } from "../../../components/ChartTooltipCard";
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

const SEARCH_MODES: readonly SearchMode[] = ["general", "id", "q"];
const SEARCH_MODE_LABELS: Partial<Record<SearchMode, string>> = {
  general: "General",
  id: "ID",
  q: "Contenido",
};

/** En modo General el input rutea automáticamente al param apropiado:
 *  string solo-dígitos → `?id=` (salto directo); cualquier otra cosa → `?q=`
 *  (búsqueda por contenido). ID y Contenido son overrides explícitos:
 *  ID fuerza numeric-only, Contenido permite buscar strings numéricos
 *  como texto dentro del body. */

/** Filtros de Notas. Búsqueda unificada con selector ID/Contenido (paridad
 *  con /plans) + prioridad + reset. Cuando hay `id` activo, el resto queda
 *  bloqueado con Tooltip explicativo. Grid 4/8/12 (CLAUDE.md regla 22). */
export function NotesFilters({
  filters, onPatch, onReset,
}: NotesFiltersProps) {
  const showReset = hasActiveFilters(filters);
  const idLocked = filters.id !== "";

  // Modo del input: General (default, smart routing), ID (fuerza numeric
  // → `?id=`) o Contenido (fuerza texto → `?q=`, incluso si es all-digits).
  // Mode inicial: si la URL trae `?q=` con contenido solo-dígitos, asumimos
  // Contenido explícito (General habría ruteado a id); en cualquier otro
  // caso, arrancamos en General.
  const initialMode: SearchMode =
    filters.q && /^\d+$/.test(filters.q) ? "q" : "general";
  const [searchMode, setSearchMode] = useState<SearchMode>(initialMode);

  // Valor "committed" derivado de la URL (source of truth).
  const committedValue =
    searchMode === "id" ? filters.id
      : searchMode === "q" ? filters.q
        : (filters.id || filters.q); // General muestra lo que haya seteado.

  // Estado local del input: se actualiza en cada keystroke sin arrastrar el
  // pipeline URL→useSearchParams→re-render (que bajo tipeo rápido reconcilía
  // el DOM controlado a un value prop stale y come caracteres). Se commitea
  // a la URL con Enter o al blur. Sincronizamos cuando la URL cambia por
  // afuera (browser back, deep link, reset, cambio de modo).
  const [inputText, setInputText] = useState<string>(committedValue);
  useEffect(() => {
    setInputText(committedValue);
  }, [committedValue]);

  const commitSearch = (v: string) => {
    if (searchMode === "id") {
      onPatch({ id: v.replace(/\D/g, ""), q: "" });
    } else if (searchMode === "q") {
      onPatch({ q: v, id: "" });
    } else {
      // General: solo-dígitos → id (salto directo), resto → q (contenido).
      if (v === "") onPatch({ id: "", q: "" });
      else if (/^\d+$/.test(v)) onPatch({ id: v, q: "" });
      else onPatch({ q: v, id: "" });
    }
  };

  const handleChangeMode = (mode: SearchMode) => {
    if (mode === searchMode) return;
    setSearchMode(mode);
    setInputText("");
    onPatch({ id: "", q: "" });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitSearch(inputText);
    }
  };
  const handleBlur = () => {
    if (inputText !== committedValue) commitSearch(inputText);
  };
  const handleClearSearch = () => {
    setInputText("");
    onPatch({ id: "", q: "" });
  };

  const hasSearchValue = inputText !== "";
  const isDirty = inputText !== committedValue;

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
              labels={SEARCH_MODE_LABELS}
              modes={SEARCH_MODES}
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
          value={inputText}
          onValueChange={(v) => setInputText(
            searchMode === "id" ? v.replace(/\D/g, "") : v,
          )}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
          placeholder={searchMode === "id"
            ? "ID exacto (ej. 1409) — Enter para buscar"
            : searchMode === "q"
              ? "Buscar en el contenido — Enter para aplicar"
              : "Buscar por ID o contenido — Enter para aplicar"}
          inputMode={searchMode === "id" ? "numeric" : "text"}
          aria-label={searchMode === "id"
            ? "Salto directo por ID de nota"
            : searchMode === "q"
              ? "Búsqueda por contenido de la nota"
              : "Búsqueda por ID o contenido"}
          description={isDirty
            ? "Enter o click afuera para aplicar la búsqueda"
            : undefined}
          color={idLocked ? "primary" : isDirty ? "warning" : "default"}
        />
      </div>

      <AppTooltip variant="action" title={LOCK_TOOLTIP} isDisabled={!idLocked}>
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
      </AppTooltip>

      <AppTooltip variant="action" title={LOCK_TOOLTIP} isDisabled={!idLocked}>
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
      </AppTooltip>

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
