import { Button } from "@heroui/button";
import { Input } from "@heroui/input";
import { Select, SelectItem } from "@heroui/select";
import { RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import type { LogEnvFilter } from "../../../api/types";
import { LOG_LEVEL_OPTIONS } from "../utils/levelMeta";
import {
  hasActiveLogsFilters, type LogsFiltersState,
} from "../types/filters";

export interface LogsFiltersProps {
  filters: LogsFiltersState;
  onPatch: (patch: Partial<LogsFiltersState>) => void;
  onReset: () => void;
  /** El embed de Infraestructura mira un entorno fijo (lo que corre ahora),
   *  así que apaga el selector en vez de duplicar el eje. */
  showEnvFilter?: boolean;
}

const ENV_OPTIONS: { key: LogEnvFilter; label: string }[] = [
  { key: "sandbox", label: "Sandbox" },
  { key: "prod", label: "Producción" },
  { key: "all", label: "Ambos entornos" },
];

/** Filtros del histórico. Todos server-side.
 *
 *  Los tres inputs de texto usan estado local + commit en Enter/blur: atar
 *  el `value` directo a la URL pierde caracteres bajo tipeo rápido en el
 *  pipeline `setSp → history → useSearchParams → re-render`.
 *
 *  No van dentro de un `<form>`: Enter dispararía un submit y recargaría. */
export function LogsFilters({
  filters, onPatch, onReset, showEnvFilter = true,
}: LogsFiltersProps) {
  const [text, setText] = useState({
    logger: filters.logger,
    q: filters.q,
    regex: filters.regex,
  });

  // Reconciliación con la URL: deep-link, browser-back o "Limpiar filtros"
  // cambian el valor committed sin pasar por el input.
  useEffect(() => {
    setText({
      logger: filters.logger,
      q: filters.q,
      regex: filters.regex,
    });
  }, [filters.logger, filters.q, filters.regex]);

  const commit = (key: "logger" | "q" | "regex") => {
    if (text[key] !== filters[key]) onPatch({ [key]: text[key] });
  };

  const handleKeyDown =
    (key: "logger" | "q" | "regex") =>
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") {
        e.preventDefault();
        commit(key);
      }
    };

  const dirty = (key: "logger" | "q" | "regex") => text[key] !== filters[key];

  return (
    <div className="space-y-3">
      {/* Columna angosta del layout (3/12): los controles ocupan el ancho
          completo en los tres breakpoints. */}
      <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-3">
        {showEnvFilter && (
          <div className="col-span-4 md:col-span-8 xl:col-span-12">
            <Select
              size="sm"
              variant="bordered"
              label="Entorno"
              aria-label="Entorno"
              disallowEmptySelection
              selectedKeys={new Set([filters.env])}
              onSelectionChange={(keys) => {
                const k = Array.from(keys)[0] as LogEnvFilter | undefined;
                if (k) onPatch({ env: k });
              }}
            >
              {ENV_OPTIONS.map((o) => (
                <SelectItem key={o.key} textValue={o.label}>
                  {o.label}
                </SelectItem>
              ))}
            </Select>
          </div>
        )}

        <div className="col-span-4 md:col-span-8 xl:col-span-12">
          <Select
            size="sm"
            variant="bordered"
            label="Nivel"
            aria-label="Nivel"
            selectionMode="multiple"
            selectedKeys={new Set(filters.levels)}
            onSelectionChange={(keys) =>
              onPatch({ levels: Array.from(keys).map(String) })
            }
            description="Vacío = todos los niveles."
          >
            {LOG_LEVEL_OPTIONS.map((lvl) => (
              <SelectItem key={lvl} textValue={lvl}>
                {lvl}
              </SelectItem>
            ))}
          </Select>
        </div>

        <div className="col-span-4 md:col-span-8 xl:col-span-12">
          <Input
            size="sm"
            variant="bordered"
            label="Logger"
            aria-label="Logger"
            placeholder="reportes_morgade._views.webhooks"
            color={dirty("logger") ? "warning" : "default"}
            value={text.logger}
            onValueChange={(v) => setText((prev) => ({ ...prev, logger: v }))}
            onKeyDown={handleKeyDown("logger")}
            onBlur={() => commit("logger")}
          />
        </div>

        <div className="col-span-4 md:col-span-8 xl:col-span-12">
          <Input
            size="sm"
            variant="bordered"
            label="Texto"
            aria-label="Buscar texto en el mensaje"
            placeholder="Enter para aplicar"
            color={dirty("q") ? "warning" : "default"}
            value={text.q}
            onValueChange={(v) => setText((prev) => ({ ...prev, q: v }))}
            onKeyDown={handleKeyDown("q")}
            onBlur={() => commit("q")}
          />
        </div>

        <div className="col-span-4 md:col-span-8 xl:col-span-12">
          <Input
            size="sm"
            variant="bordered"
            label="Regex"
            aria-label="Filtrar por expresión regular POSIX"
            placeholder="POSIX — Enter para aplicar"
            color={dirty("regex") ? "warning" : "default"}
            value={text.regex}
            onValueChange={(v) => setText((prev) => ({ ...prev, regex: v }))}
            onKeyDown={handleKeyDown("regex")}
            onBlur={() => commit("regex")}
            description="Se compila server-side: uno inválido devuelve error."
          />
        </div>
      </div>

      <div className="flex justify-end">
        <Button
          size="sm"
          variant="light"
          startContent={<RotateCcw size={14} />}
          isDisabled={!hasActiveLogsFilters(filters)}
          onPress={onReset}
        >
          Limpiar filtros
        </Button>
      </div>
    </div>
  );
}
