import { Button } from "@heroui/button";
import { Input } from "@heroui/input";
import { Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  SearchModeSelector,
  type SearchMode,
} from "../../../components/SearchModeSelector";
import SelectorRangoHoras from "../../../components/SelectorRangoHoras/SelectorRangoHoras";
import { formatearRangoVisual } from "../../../components/SelectorRangoHoras/utils/rangoHoras";
import {
  LOGS_RANGE_LABELS,
  type LogsGlobalOverride,
} from "../types/filters";

export interface LogsGlobalFilterBarProps {
  value: LogsGlobalOverride;
  onChange: (next: LogsGlobalOverride) => void;
}

const SEARCH_MODES: readonly SearchMode[] = ["q", "regex"];
const SEARCH_LABELS: Partial<Record<SearchMode, string>> = {
  q: "Texto",
  regex: "Regex",
};

/** Barra por encima del workspace que aplica **un rango horario y/o una
 *  búsqueda** simultáneos a **todos** los terminales — sin pisar sus filtros
 *  propios, que reaparecen apenas se apaga cada toggle.
 *
 *  El caso motivante es correlacionar: veo un error en un service y quiero
 *  ver qué pasó en otros dos, abiertos en otra terminal, a la MISMA hora.
 *  Ir terminal por terminal cambiando la ventana es exactamente el paso que
 *  esto ahorra.
 *
 *  Cada campo se activa con su propio checkbox — mantener el rango global sin
 *  la búsqueda global es un caso normal. El overlay vive en memoria del
 *  workspace (no en URL): es un modo de debug puntual, no una vista para
 *  compartir. */
export function LogsGlobalFilterBar({
  value,
  onChange,
}: LogsGlobalFilterBarProps) {
  // Igual que en `LogsFilterBar`: input local + commit en Enter/blur para no
  // perder caracteres bajo tipeo rápido.
  const [text, setText] = useState(value.regex || value.q);
  const [mode, setMode] = useState<SearchMode>(value.regex ? "regex" : "q");

  useEffect(() => {
    setText(value.regex || value.q);
    if (value.regex) setMode("regex");
    else if (value.q) setMode("q");
  }, [value.q, value.regex]);

  const commitSearch = (v: string, nextMode: SearchMode) => {
    const patch =
      nextMode === "regex"
        ? { q: "", regex: v, useSearch: v !== "" || value.useSearch }
        : { q: v, regex: "", useSearch: v !== "" || value.useSearch };
    onChange({ ...value, ...patch });
  };

  const searchDirty = text !== (mode === "regex" ? value.regex : value.q);

  const rangeSummary = useMemo(() => {
    if (value.preset !== "custom") return LOGS_RANGE_LABELS[value.preset];
    const d = formatearRangoVisual(value.since);
    const h = formatearRangoVisual(value.until);
    if (d && h) return `${d} → ${h}`;
    if (d) return `desde ${d}`;
    if (h) return `hasta ${h}`;
    return "rango a medida";
  }, [value.preset, value.since, value.until]);

  return (
    <div
      // Superficie diferenciada para que quede claro que no es un terminal.
      // El borde primario cuando hay algo activo marca "estás en modo overlay"
      // — quien mire de reojo se acuerda de por qué las tres consolas miran a
      // la misma hora.
      className={`flex-shrink-0 flex items-center gap-2 px-2 py-1 rounded-md border ${
        value.useRange || value.useSearch
          ? "border-primary bg-primary-50/40"
          : "border-divider bg-default-50"
      }`}
    >
      <span
        className="shrink-0 font-mono text-[10px] uppercase tracking-wide text-default-600"
        title="Se aplica sobre todos los terminales sin borrar sus propios filtros"
      >
        Global
      </span>

      {/* Rango horario global. El checkbox activa el override; el selector
          siempre está clickeable — cambiar el rango prende el flag solo. */}
      <label className="flex items-center gap-1.5 text-xs text-default-700 select-none cursor-pointer">
        <input
          type="checkbox"
          checked={value.useRange}
          onChange={(e) => onChange({ ...value, useRange: e.target.checked })}
          className="cursor-pointer"
          aria-label="Aplicar el rango horario a todos los terminales"
        />
        <span className="shrink-0">Ventana</span>
      </label>
      <SelectorRangoHoras
        iconOnly
        periodo={value.preset}
        desde={value.since}
        hasta={value.until}
        onChange={(preset, since, until) =>
          onChange({ ...value, preset, since, until, useRange: true })
        }
        onReset={() =>
          onChange({
            ...value,
            preset: "1h",
            since: "",
            until: "",
            useRange: false,
          })
        }
      />
      <span className="shrink-0 max-w-[180px] truncate font-mono text-[11px] text-default-500">
        {rangeSummary}
      </span>

      {/* Búsqueda global. Mismo patrón que la barra por terminal, pero con
          checkbox propio: prender la búsqueda global sin la ventana global es
          un caso legítimo. */}
      <label className="flex items-center gap-1.5 text-xs text-default-700 select-none cursor-pointer">
        <input
          type="checkbox"
          checked={value.useSearch}
          onChange={(e) => onChange({ ...value, useSearch: e.target.checked })}
          className="cursor-pointer"
          aria-label="Aplicar la búsqueda a todos los terminales"
        />
        <span className="shrink-0">Búsqueda</span>
      </label>
      <div className="min-w-[160px] max-w-[320px] flex-1">
        <Input
          size="sm"
          variant="bordered"
          classNames={{ inputWrapper: "h-7 min-h-7", input: "text-xs" }}
          aria-label={
            mode === "regex"
              ? "Buscar por expresión regular POSIX en todos los terminales"
              : "Buscar texto en todos los terminales"
          }
          placeholder={
            mode === "regex" ? "POSIX — Enter" : "Buscar en todos — Enter"
          }
          color={searchDirty ? "warning" : "default"}
          value={text}
          onValueChange={setText}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitSearch(text, mode);
            }
          }}
          onBlur={() => commitSearch(text, mode)}
          startContent={
            <SearchModeSelector
              value={mode}
              onChange={(next) => {
                setMode(next);
                if (text) commitSearch(text, next);
              }}
              labels={SEARCH_LABELS}
              modes={SEARCH_MODES}
            />
          }
          endContent={
            text ? (
              <button
                type="button"
                aria-label="Limpiar la búsqueda global"
                onClick={() => {
                  setText("");
                  commitSearch("", mode);
                }}
                className="text-default-400 hover:text-foreground rounded outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <X size={12} />
              </button>
            ) : (
              <Search size={12} className="text-default-400" />
            )
          }
        />
      </div>

      {(value.useRange || value.useSearch) && (
        <Button
          size="sm"
          variant="light"
          color="danger"
          onPress={() =>
            onChange({
              useRange: false,
              preset: "1h",
              since: "",
              until: "",
              useSearch: false,
              q: "",
              regex: "",
            })
          }
        >
          Apagar overlay
        </Button>
      )}
    </div>
  );
}
