import { Select, SelectItem } from "@heroui/select";
import { PLAN_PRIORITY_LABELS } from "../api/labels";
import { PLAN_PRIORITY_VALUES, type PlanPriority } from "../api/types";

export interface SelectPrioridadProps {
  /** Valor seleccionado. "" = sin selección (válido si `includeNone`). */
  value: PlanPriority | "";
  onChange: (value: PlanPriority | "") => void;
  /** Si true, muestra una opción "ninguna" arriba (filtros opcionales).
   *  Default false — para forms donde priority es requerido. */
  includeNone?: boolean;
  /** Texto de la opción "ninguna" (ej. "Todas" en filtros, "Sin prioridad"
   *  en forms opcionales). Default "Sin prioridad". */
  noneLabel?: string;
  label?: string;
  description?: string;
  isRequired?: boolean;
  isDisabled?: boolean;
  ariaLabel?: string;
}

/** Selector estandarizado de PlanPriority. Reusable entre Plans y Notas
 *  (ambos comparten el mismo enum). */
export function SelectPrioridad({
  value, onChange,
  includeNone = false,
  noneLabel = "Sin prioridad",
  label = "Prioridad",
  description,
  isRequired = false,
  isDisabled = false,
  ariaLabel,
}: SelectPrioridadProps) {
  return (
    <Select
      size="sm"
      variant="bordered"
      label={label}
      description={description}
      isRequired={isRequired}
      isDisabled={isDisabled}
      selectedKeys={value ? new Set([value]) : new Set()}
      onSelectionChange={(keys) => {
        const k = Array.from(keys)[0] as PlanPriority | "" | undefined;
        onChange((k ?? "") as PlanPriority | "");
      }}
      aria-label={ariaLabel ?? label}
    >
      <>
        {includeNone && <SelectItem key="">{noneLabel}</SelectItem>}
        {PLAN_PRIORITY_VALUES.map((p) => (
          <SelectItem key={p} textValue={PLAN_PRIORITY_LABELS[p]}>
            {PLAN_PRIORITY_LABELS[p]}
          </SelectItem>
        ))}
      </>
    </Select>
  );
}
