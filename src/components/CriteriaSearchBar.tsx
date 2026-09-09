import { Checkbox } from "@heroui/checkbox";
import { Button } from "@heroui/button";
import { Input } from "@heroui/input";
import { getLocalTimeZone, parseDate } from "@internationalized/date";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { AppTooltip } from "./ChartTooltipCard";
import { SearchModeSelector, type SearchMode } from "./SearchModeSelector";
import SelectorRangoFechas from "./SelectorRangoFechas/SelectorRangoFechas";

export interface CriteriaDateRange {
  /** ISO-8601 UTC "" = sin filtro. */
  since: string;
  /** ISO-8601 UTC "" = sin filtro. */
  until: string;
  onChange: (since: string, until: string) => void;
  onReset: () => void;
}

export interface CriteriaToggle {
  key: string;
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  tooltip?: string;
  isDisabled?: boolean;
  hidden?: boolean;
}

export interface CriteriaSearchBarProps {
  // ---- Modo activo + selector ----
  modes: readonly SearchMode[];
  modeLabels: Partial<Record<SearchMode, string>>;
  mode: SearchMode;
  onModeChange: (mode: SearchMode) => void;

  // ---- Modos texto (id / q / general) ----
  /** Valor "committed" en la URL/estado externo. Usado para reconciliar el
   *  input local. Vacío = sin filtro. */
  textValue: string;
  /** Se dispara al presionar Enter o al blur si el texto cambió. El caller
   *  decide cómo mapear el value al patch (id vs q vs general routing). */
  onTextCommit: (mode: SearchMode, value: string) => void;
  textPlaceholders?: Partial<Record<SearchMode, string>>;
  textAriaLabels?: Partial<Record<SearchMode, string>>;

  // ---- Modo slug (opcional) ----
  /** Renderer que recibe start/end content y devuelve el widget (típicamente
   *  un Autocomplete de HeroUI). Se llama únicamente cuando `mode === "slug"`. */
  slugRenderer?: (params: {
    startContent: React.ReactNode;
    endContent: React.ReactNode;
    isDisabled: boolean;
  }) => React.ReactNode;
  /** True si el usuario ya eligió un slug (para mostrar la X). */
  hasSlugValue?: boolean;
  /** Callback de la X cuando se limpia el slug. */
  onSlugClear?: () => void;

  // ---- Modos fecha (opcionales, solo si "created" / "deadline" están en `modes`) ----
  createdRange?: CriteriaDateRange;
  deadlineRange?: CriteriaDateRange;

  // ---- Lock (modo ID con valor activo — bloquea el resto) ----
  isLocked?: boolean;
  lockedTooltip?: string;

  // ---- Fila hermana: checkboxes + acciones ----
  toggles?: CriteriaToggle[];
  /** Widget que abre el popover de filtros avanzados (icon-button + Popover).
   *  Se renderiza en el endContent del input activo. */
  advancedTrigger?: React.ReactNode;
  /** Acciones extra a la derecha de la fila de toggles (ej. Export XLSX). */
  extraActions?: React.ReactNode;
  showReset?: boolean;
  onReset?: () => void;

  /** Muestra el badge de "sin scroll" del grid (padding vertical de la fila
   *  hermana). Default true. Poner false cuando la barra se embebe en un
   *  layout compacto ya con su propio padding. */
  showSiblingRow?: boolean;
}

const DEFAULT_TEXT_PLACEHOLDERS: Partial<Record<SearchMode, string>> = {
  id: "ID exacto — Enter para buscar",
  q: "Buscar — Enter para aplicar",
  general: "Buscar — Enter para aplicar",
};
const DEFAULT_TEXT_ARIA_LABELS: Partial<Record<SearchMode, string>> = {
  id: "Salto directo por ID",
  q: "Búsqueda por texto",
  general: "Búsqueda por ID o texto",
};

/** Barra de búsqueda multi-criterio.
 *
 *  Estructura visible:
 *  - Widget principal (input/autocomplete/date-range) que crece con `flex-1`:
 *    - `startContent` = SearchModeSelector
 *    - `endContent`   = [X clear (si aplica)] + advancedTrigger (opcional)
 *  - A la derecha (o abajo cuando no entra), en la fila hermana:
 *    - Checkboxes (toggles binarios, min-styled, `whitespace-nowrap`)
 *    - extraActions y botón Limpiar
 *
 *  Los toggles NUNCA van dentro del popover avanzado — regla de diseño del
 *  panel (memory feedback_search_bar_layout). El contenedor usa `flex-wrap`
 *  y el widget tiene `min-w-[280px]`: cuando la sibling row no entra al lado,
 *  wrappea a la segunda línea. Regla: el widget nunca se comprime debajo del
 *  min-w — en modo Creado/Deadline el `<Select>` interno se rompe visualmente
 *  si el value slot queda por debajo de ~140px.
 *
 *  Los criterios de fecha ("created"/"deadline") reemplazan el input por
 *  `SelectorRangoFechas` en variante inline (misma altura, mismo start/end
 *  content). */
export function CriteriaSearchBar({
  modes,
  modeLabels,
  mode,
  onModeChange,
  textValue,
  onTextCommit,
  textPlaceholders,
  textAriaLabels,
  slugRenderer,
  hasSlugValue = false,
  onSlugClear,
  createdRange,
  deadlineRange,
  isLocked = false,
  lockedTooltip = "Filtrando por ID exacto — los demás filtros no aplican",
  toggles,
  advancedTrigger,
  extraActions,
  showReset = false,
  onReset,
  showSiblingRow = true,
}: CriteriaSearchBarProps) {
  const isTextMode = mode === "id" || mode === "q" || mode === "general";
  const isSlugMode = mode === "slug";
  const isDateMode = mode === "created" || mode === "deadline";

  // Estado local del input para modos texto — evita el bug de pérdida de
  // caracteres del pipeline URL→useSearchParams→re-render bajo tipeo rápido.
  const [inputText, setInputText] = useState<string>(textValue);
  useEffect(() => {
    if (isTextMode) setInputText(textValue);
  }, [textValue, isTextMode]);

  const commitText = (v: string) => {
    onTextCommit(mode, v);
  };

  const handleTextKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitText(inputText);
    }
  };
  const handleTextBlur = () => {
    if (inputText !== textValue) commitText(inputText);
  };

  const isDirty = isTextMode && inputText !== textValue;

  const hasTextValue = isTextMode && inputText !== "";
  const hasDateValue =
    isDateMode &&
    ((mode === "created" &&
      createdRange &&
      (createdRange.since !== "" || createdRange.until !== "")) ||
      (mode === "deadline" &&
        deadlineRange &&
        (deadlineRange.since !== "" || deadlineRange.until !== "")));
  const showXClear =
    (isTextMode && hasTextValue) ||
    (isSlugMode && hasSlugValue) ||
    (isDateMode && hasDateValue);

  const handleClickClear = () => {
    if (isTextMode) {
      setInputText("");
      commitText("");
    } else if (isSlugMode) {
      onSlugClear?.();
    } else if (isDateMode) {
      if (mode === "created") createdRange?.onReset();
      if (mode === "deadline") deadlineRange?.onReset();
    }
  };

  const startContent = (
    <SearchModeSelector
      value={mode}
      onChange={onModeChange}
      labels={modeLabels}
      modes={modes}
    />
  );

  const endContent = (
    <div className="flex items-center gap-1">
      {showXClear && (
        <button
          type="button"
          aria-label="Limpiar búsqueda"
          onClick={handleClickClear}
          className="text-default-400 hover:text-foreground"
        >
          <X size={14} />
        </button>
      )}
      {advancedTrigger}
    </div>
  );

  const placeholders = {
    ...DEFAULT_TEXT_PLACEHOLDERS,
    ...(textPlaceholders ?? {}),
  };
  const ariaLabels = { ...DEFAULT_TEXT_ARIA_LABELS, ...(textAriaLabels ?? {}) };

  let widget: React.ReactNode;
  if (isSlugMode && slugRenderer) {
    widget = slugRenderer({ startContent, endContent, isDisabled: isLocked });
  } else if (isDateMode) {
    const range = mode === "created" ? createdRange : deadlineRange;
    if (!range) {
      // Modo declarado pero sin range provisto — render defensivo: caemos
      // a input vacío deshabilitado para no romper la UI.
      widget = (
        <Input
          size="sm"
          variant="bordered"
          isDisabled
          startContent={startContent}
          value=""
          aria-label="Filtro de fecha no disponible"
        />
      );
    } else {
      widget = (
        <SelectorRangoFechas
          inline
          label={mode === "created" ? "Creado" : "Deadline"}
          desde={isoToYmd(range.since)}
          hasta={isoToYmd(range.until)}
          onChange={(desde, hasta) =>
            range.onChange(ymdToIsoSince(desde), ymdToIsoUntil(hasta))
          }
          onReset={range.onReset}
          startContent={startContent}
          endContent={endContent}
        />
      );
    }
  } else {
    // isTextMode (default)
    widget = (
      <Input
        size="sm"
        variant="bordered"
        label=""
        startContent={startContent}
        endContent={endContent}
        value={inputText}
        onValueChange={(v) =>
          setInputText(mode === "id" ? v.replace(/\D/g, "") : v)
        }
        onKeyDown={handleTextKeyDown}
        onBlur={handleTextBlur}
        placeholder={placeholders[mode] ?? ""}
        inputMode={mode === "id" ? "numeric" : "text"}
        aria-label={ariaLabels[mode] ?? "Búsqueda"}
        description={
          isDirty ? "Enter o click afuera para aplicar la búsqueda" : undefined
        }
        color={isLocked ? "primary" : isDirty ? "warning" : "default"}
      />
    );
  }

  const visibleToggles = (toggles ?? []).filter((t) => !t.hidden);
  const hasSiblingRow =
    showSiblingRow &&
    (visibleToggles.length > 0 || Boolean(extraActions) || showReset);

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 w-full min-w-0">
      <div className="flex-1 min-w-[280px]">{widget}</div>
      {hasSiblingRow && (
        <div className="flex items-center gap-x-4 shrink-0">
          {visibleToggles.map((t) => {
            const cb = (
              <Checkbox
                size="sm"
                isSelected={t.checked}
                onValueChange={t.onChange}
                isDisabled={t.isDisabled ?? isLocked}
                classNames={{ label: "text-xs whitespace-nowrap" }}
              >
                {t.label}
              </Checkbox>
            );
            if (t.tooltip || isLocked) {
              return (
                <AppTooltip
                  key={t.key}
                  variant="action"
                  title={isLocked ? lockedTooltip : (t.tooltip ?? t.label)}
                >
                  <div>{cb}</div>
                </AppTooltip>
              );
            }
            return <div key={t.key}>{cb}</div>;
          })}
          {extraActions}
          {showReset && onReset && (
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
      )}
    </div>
  );
}

// ---- Helpers date ISO ⇄ YMD ---------------------------------------

function isoToYmd(iso: string): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}
function ymdToIsoSince(ymd: string): string {
  if (!ymd) return "";
  try {
    return parseDate(ymd).toDate(getLocalTimeZone()).toISOString();
  } catch {
    return "";
  }
}
function ymdToIsoUntil(ymd: string): string {
  if (!ymd) return "";
  try {
    const d = parseDate(ymd).toDate(getLocalTimeZone());
    d.setHours(23, 59, 59, 999);
    return d.toISOString();
  } catch {
    return "";
  }
}
