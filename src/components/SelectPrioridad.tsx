import { PLAN_PRIORITY_LABELS } from "../api/labels";
import { PLAN_PRIORITY_VALUES, type PlanPriority } from "../api/types";
import { Selector } from "./Selector";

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
  labelPlacement?: "inside" | "outside" | "outside-left";
  description?: string;
  isRequired?: boolean;
  isDisabled?: boolean;
  ariaLabel?: string;
}

interface PrioridadItem { value: PlanPriority; label: string }

const ITEMS: PrioridadItem[] = PLAN_PRIORITY_VALUES.map((p) => ({
  value: p, label: PLAN_PRIORITY_LABELS[p],
}));

/** Selector estandarizado de PlanPriority. Reusable entre Plans y Notas
 *  (ambos comparten el mismo enum). */
export function SelectPrioridad({
  value, onChange,
  includeNone = false,
  noneLabel = "Sin prioridad",
  label = "Prioridad",
  labelPlacement,
  description,
  isRequired = false,
  isDisabled = false,
  ariaLabel,
}: SelectPrioridadProps) {
  return (
    <Selector<PrioridadItem>
      items={ITEMS}
      getKey={(i) => i.value}
      getPrimary={(i) => i.label}
      searchable={false}
      value={value}
      onChange={(v) => onChange((v ?? "") as PlanPriority | "")}
      includeNone={includeNone}
      noneLabel={noneLabel}
      label={label}
      labelPlacement={labelPlacement}
      description={description}
      isRequired={isRequired}
      isDisabled={isDisabled}
      ariaLabel={ariaLabel}
    />
  );
}
