import { Button } from "@heroui/button";
import { Select, SelectItem } from "@heroui/select";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { CriteriaSearchBar } from "../../../components/CriteriaSearchBar";
import { type SearchMode } from "../../../components/SearchModeSelector";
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
const SEARCH_MODE_PLACEHOLDERS: Partial<Record<SearchMode, string>> = {
  id: "ID exacto (ej. 1409) — Enter para buscar",
  q: "Buscar en el contenido — Enter para aplicar",
  general: "Buscar por ID o contenido — Enter para aplicar",
};
const SEARCH_MODE_ARIA_LABELS: Partial<Record<SearchMode, string>> = {
  id: "Salto directo por ID de nota",
  q: "Búsqueda por contenido de la nota",
  general: "Búsqueda por ID o contenido",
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

  // Modo inicial: si la URL trae `?q=` con contenido solo-dígitos, asumimos
  // Contenido explícito (General habría ruteado a id); en cualquier otro
  // caso, arrancamos en General.
  const initialMode: SearchMode =
    filters.q && /^\d+$/.test(filters.q) ? "q" : "general";
  const [searchMode, setSearchMode] = useState<SearchMode>(initialMode);
  useEffect(() => {
    // Reconciliación defensiva ante deep-links / browser-back con id o q
    // seteado que no matchea el modo actual.
    if (filters.id && searchMode !== "id" && searchMode !== "general") {
      setSearchMode("id");
    } else if (filters.q && !filters.id
      && searchMode !== "q" && searchMode !== "general") {
      setSearchMode("q");
    }
  }, [filters.id, filters.q, searchMode]);

  // Valor "committed" derivado de la URL (source of truth). General muestra
  // lo que haya seteado (id o q); ID muestra filters.id; Contenido muestra
  // filters.q.
  const committedTextValue =
    searchMode === "id" ? filters.id
      : searchMode === "q" ? filters.q
        : (filters.id || filters.q);

  const handleTextCommit = (mode: SearchMode, v: string) => {
    if (mode === "id") {
      onPatch({ id: v.replace(/\D/g, ""), q: "" });
    } else if (mode === "q") {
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
    onPatch({ id: "", q: "" });
  };

  return (
    <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4 md:gap-5 xl:gap-6 items-end">
      <div className="col-span-4 md:col-span-4 xl:col-span-7">
        <CriteriaSearchBar
          modes={SEARCH_MODES}
          modeLabels={SEARCH_MODE_LABELS}
          mode={searchMode}
          onModeChange={handleChangeMode}
          textValue={committedTextValue}
          onTextCommit={handleTextCommit}
          textPlaceholders={SEARCH_MODE_PLACEHOLDERS}
          textAriaLabels={SEARCH_MODE_ARIA_LABELS}
          isLocked={idLocked}
          lockedTooltip={LOCK_TOOLTIP}
          showSiblingRow={false}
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
