import { Popover, PopoverContent, PopoverTrigger } from "@heroui/popover";
import { ChevronDown } from "lucide-react";

export type SearchMode =
  | "id" | "q" | "slug" | "general"
  | "created" | "deadline"
  /** Búsqueda por expresión regular. La usa `/logs`, donde el server acepta
   *  substring (`q`) o POSIX (`regex`) sobre el mismo campo. */
  | "regex";

export interface SearchModeSelectorProps {
  value: SearchMode;
  onChange: (next: SearchMode) => void;
  /** Etiquetas mostradas en el trigger y en el menú. Cada página elige
   *  el wording: "ID" / "Título" para Plans, "ID" / "Contenido" para Notes. */
  labels: Partial<Record<SearchMode, string>>;
  /** Modos habilitados en el orden en que se muestran. Default: ["id", "q"]. */
  modes?: readonly SearchMode[];
}

/** Botón compacto + Popover para alternar el criterio de un input de búsqueda
 *  unificado (ID exacto vs. texto libre vs. slug del catálogo). Va dentro del
 *  `startContent` de un <Input> o <Autocomplete>. Mantiene paridad visual
 *  entre /plans y /notes. */
export function SearchModeSelector({
  value, onChange, labels, modes = ["id", "q"],
}: SearchModeSelectorProps) {
  const labelFor = (m: SearchMode): string => labels[m] ?? m;
  return (
    <Popover placement="bottom-start">
      <PopoverTrigger>
        <button
          type="button"
          aria-label={`Criterio de búsqueda: ${labelFor(value)}`}
          className="flex items-center gap-1 -ml-1 pr-2 pl-1 py-0.5 rounded text-default-600 hover:bg-default-100 transition text-sm border-r border-divider"
        >
          <span className="font-medium">{labelFor(value)}</span>
          <ChevronDown size={12} />
        </button>
      </PopoverTrigger>
      <PopoverContent className="p-1 w-auto bg-content2 border-2 border-default-300 shadow-large rounded-medium">
        <ul className="flex flex-col whitespace-nowrap" role="listbox">
          {modes.map((mode) => {
            const selected = value === mode;
            return (
              <li key={mode} role="option" aria-selected={selected}>
                <button
                  type="button"
                  onClick={() => onChange(mode)}
                  className={
                    "w-full text-left px-3 py-1.5 text-sm rounded transition " + (
                      selected
                        ? "bg-primary-50 text-primary font-medium"
                        : "hover:bg-default-100 text-foreground"
                    )
                  }
                >
                  {labelFor(mode)}
                </button>
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
