import { Button } from "@heroui/button";
import { Input } from "@heroui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@heroui/popover";
import { Switch } from "@heroui/switch";
import { SlidersHorizontal } from "lucide-react";
import { useEffect, useState } from "react";
import type { PipelineRunFilters } from "../types/pipelineCostFilters";
import { PlanRefLink } from "./PlanRefLink";

interface Props {
  filters: PipelineRunFilters;
  onPatch: (patch: Partial<PipelineRunFilters>) => void;
}

/** Campos numéricos del popover. `label` describe la unidad porque "wall ≥"
 *  sin unidad es indescifrable. */
const THRESHOLDS: {
  key: keyof PipelineRunFilters;
  label: string;
  placeholder: string;
}[] = [
  { key: "costUsdGte", label: "Costo ≥ (US$)", placeholder: "50" },
  { key: "costUsdLte", label: "Costo ≤ (US$)", placeholder: "500" },
  { key: "turnsGte", label: "Turnos ≥", placeholder: "2000" },
  { key: "roundsGte", label: "Rondas ≥", placeholder: "10" },
  { key: "execCountGte", label: "Corridas ≥", placeholder: "50" },
  { key: "idleTimeSGte", label: "Espera ≥ (seg)", placeholder: "86400" },
  { key: "agentTimeSGte", label: "Cómputo ≥ (seg)", placeholder: "3600" },
  { key: "wallTimeSGte", label: "Reloj ≥ (seg)", placeholder: "3600" },
];

/** `hint` es `ReactNode` y no `string` porque los `#id` que menciona son
 *  planes reales y se clickean para abrir su ficha. */
const FLAGS: {
  key: keyof PipelineRunFilters;
  label: string;
  hint?: React.ReactNode;
}[] = [
  { key: "hasQuestions", label: "Con preguntas a un humano" },
  { key: "hasTelemetry", label: "Con telemetría" },
  {
    key: "workDiscarded",
    label: "Trabajo descartado",
    hint: (
      <>
        El pipeline tiró trabajo (<PlanRefLink planId={2381} />). No significa
        que el ticket sea caro.
      </>
    ),
  },
  {
    key: "multiWorker",
    label: "Múltiples workers",
    hint: (
      <>
        Dos procesos sobre el mismo job — el bug de concurrencia{" "}
        <PlanRefLink planId={2381} />.
      </>
    ),
  },
  { key: "mineOnly", label: "Sólo míos" },
  { key: "awaitingHuman", label: "Esperando a un humano" },
];

/** Filtros avanzados: umbrales numéricos + flags.
 *
 *  Los inputs de texto siguen el patrón **"estado local + commit"**
 *  (peculiaridad #5): un `<Input value={filters.x}>` atado directo pierde
 *  caracteres bajo tipeo rápido, porque el pipeline
 *  `setSp → history → useSearchParams → re-render` de react-router-dom no
 *  alcanza a devolver el valor antes de la próxima tecla. Se commitea en
 *  Enter y en blur. */
export function PipelineRunAdvancedFiltersPopover({ filters, onPatch }: Props) {
  const activeCount =
    THRESHOLDS.filter((t) => String(filters[t.key] ?? "").trim() !== "").length +
    FLAGS.filter((f) => filters[f.key] === true).length +
    (filters.dedupe ? 0 : 1);

  return (
    <Popover placement="bottom-end">
      <PopoverTrigger>
        <Button
          size="sm"
          variant="flat"
          color={activeCount > 0 ? "primary" : "default"}
          startContent={<SlidersHorizontal size={14} />}
        >
          Avanzados{activeCount > 0 ? ` (${activeCount})` : ""}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="p-3 w-80 max-h-[70vh] overflow-y-auto">
        <div className="flex flex-col gap-3 w-full">
          <p className="text-xs font-semibold text-default-500 uppercase">
            Umbrales
          </p>
          <div className="grid grid-cols-2 gap-2">
            {THRESHOLDS.map((t) => (
              <CommittedInput
                key={String(t.key)}
                label={t.label}
                placeholder={t.placeholder}
                value={String(filters[t.key] ?? "")}
                onCommit={(v) => onPatch({ [t.key]: v } as Partial<PipelineRunFilters>)}
              />
            ))}
          </div>

          <p className="text-xs font-semibold text-default-500 uppercase pt-1">
            Flags
          </p>
          <div className="flex flex-col gap-2">
            {FLAGS.map((f) => (
              <div key={String(f.key)}>
                <Switch
                  size="sm"
                  isSelected={filters[f.key] === true}
                  onValueChange={(v) =>
                    onPatch({ [f.key]: v } as Partial<PipelineRunFilters>)
                  }
                >
                  <span className="text-xs">{f.label}</span>
                </Switch>
                {f.hint && (
                  <p className="text-[10px] text-default-400 ml-9 -mt-0.5">
                    {f.hint}
                  </p>
                )}
              </div>
            ))}
          </div>

          <div className="pt-1 border-t border-divider">
            <Switch
              size="sm"
              isSelected={!filters.dedupe}
              onValueChange={(v) => onPatch({ dedupe: !v })}
            >
              <span className="text-xs">Mostrar costo crudo</span>
            </Switch>
            <p className="text-[10px] text-default-400 ml-9 -mt-0.5">
              Incluye el doble-registro del worker (
              <PlanRefLink planId={2367} />
              ). Infla el costo ~4%;
              sirve para comparar contra cifras viejas.
            </p>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Input con estado local que sólo escribe a la URL en Enter o blur.
 *  Ver el comentario del componente padre. */
function CommittedInput({
  label, placeholder, value, onCommit,
}: {
  label: string;
  placeholder: string;
  value: string;
  onCommit: (v: string) => void;
}) {
  const [text, setText] = useState(value);

  // Re-sincroniza cuando el valor cambia desde afuera (ej. "Limpiar filtros"
  // o navegación con el botón atrás). Sin esto el input quedaría mostrando lo
  // que el user tipeó sobre un filtro que ya no existe.
  useEffect(() => {
    setText(value);
  }, [value]);

  return (
    <Input
      size="sm"
      label={label}
      placeholder={placeholder}
      value={text}
      onValueChange={setText}
      onBlur={() => onCommit(text)}
      onKeyDown={(e) => {
        if (e.key === "Enter") onCommit(text);
      }}
      classNames={{ label: "text-[10px]", input: "text-xs" }}
    />
  );
}
