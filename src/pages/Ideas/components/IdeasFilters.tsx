import { Button } from "@heroui/button";
import { Input } from "@heroui/input";
import { Select, SelectItem } from "@heroui/select";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { FrontendProjectLite } from "../../../api/types";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import {
  SearchModeSelector, type SearchMode,
} from "../../../components/SearchModeSelector";
import { SelectTeam } from "../../../components/SelectTeam";
import { Selector } from "../../../components/Selector";
import {
  hasActiveFilters, IDEA_STATUS_VALUES, type IdeaFilters,
} from "../types/filters";
import { STATUS_LABEL } from "../utils/ideaChipColors";
import type { IdeaStatus } from "../../../api/types";

export interface IdeasFiltersProps {
  filters: IdeaFilters;
  onPatch: (patch: Partial<IdeaFilters>) => void;
  onReset: () => void;
}

const LOCK_TOOLTIP = "Filtrando por ID exacto — los demás filtros no aplican";

const SEARCH_MODES: readonly SearchMode[] = ["general", "id", "q"];
const SEARCH_MODE_LABELS: Partial<Record<SearchMode, string>> = {
  general: "General",
  id: "ID",
  q: "Título",
};

/** Filtros de Ideas. Búsqueda unificada (id + título) + status + fe_project +
 *  team dueño + reset. Cuando hay `id` activo, el resto queda bloqueado con
 *  Tooltip. Grid 4/8/12 (CLAUDE.md regla 22). Paridad con NotesFilters. */
export function IdeasFilters({
  filters, onPatch, onReset,
}: IdeasFiltersProps) {
  const showReset = hasActiveFilters(filters);
  const idLocked = filters.id !== "";

  const initialMode: SearchMode =
    filters.q && /^\d+$/.test(filters.q) ? "q" : "general";
  const [searchMode, setSearchMode] = useState<SearchMode>(initialMode);

  const committedValue =
    searchMode === "id" ? filters.id
      : searchMode === "q" ? filters.q
        : (filters.id || filters.q);

  // Estado local del input + commit en Enter/blur (evita el bug de pérdida de
  // caracteres del pipeline URL→useSearchParams→re-render, ver CLAUDE.md §5).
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
      <div className="col-span-4 md:col-span-4 xl:col-span-5">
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
            ? "ID exacto (ej. 57) — Enter para buscar"
            : searchMode === "q"
              ? "Buscar por título — Enter para aplicar"
              : "Buscar por ID o título — Enter para aplicar"}
          inputMode={searchMode === "id" ? "numeric" : "text"}
          aria-label={searchMode === "id"
            ? "Salto directo por ID de idea"
            : searchMode === "q"
              ? "Búsqueda por título de la idea"
              : "Búsqueda por ID o título"}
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
            selectedKeys={filters.status ? new Set([filters.status]) : new Set()}
            onSelectionChange={(keys) => {
              const next = Array.from(keys)[0] as IdeaStatus | undefined;
              onPatch({ status: next ?? "" });
            }}
            aria-label="Filtrar por estado"
            isDisabled={idLocked}
          >
            <>
              <SelectItem key="">Todos</SelectItem>
              {IDEA_STATUS_VALUES.map((s) => (
                <SelectItem key={s}>{STATUS_LABEL[s]}</SelectItem>
              ))}
            </>
          </Select>
        </div>
      </AppTooltip>

      <AppTooltip variant="action" title={LOCK_TOOLTIP} isDisabled={!idLocked}>
        <div className="col-span-2 md:col-span-2 xl:col-span-2">
          <Selector<FrontendProjectLite>
            query={{
              key: ["getListarFrontendProjectsPicker"],
              fn: async () => (
                await mcp.get<FrontendProjectLite[]>(
                  "/api/management/frontend_projects",
                )
              ).data,
              staleTime: 60_000,
            }}
            getKey={(p) => p.slug}
            getPrimary={(p) => p.name}
            getSecondary={(p) => p.slug}
            getSearchText={(p) => `${p.name} (${p.slug})`}
            value={filters.fe_project_slug}
            onChange={(v) => onPatch({ fe_project_slug: v })}
            includeNone
            noneLabel="Todos los FE"
            label="Frontend"
            ariaLabel="Filtrar por frontend project"
            isDisabled={idLocked}
          />
        </div>
      </AppTooltip>

      <AppTooltip variant="action" title={LOCK_TOOLTIP} isDisabled={!idLocked}>
        <div className="col-span-4 md:col-span-4 xl:col-span-2">
          <SelectTeam
            value={filters.owner_team_role_slug}
            onChange={(v) => onPatch({ owner_team_role_slug: v })}
            includeNone
            noneLabel="Todos los teams"
            label="Team dueño"
            ariaLabel="Filtrar por team dueño"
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
