import { Select, SelectItem } from "@heroui/select";
import { PLAN_STATUS_LABELS } from "../api/labels";
import { PLAN_STATUS_VALUES, type PlanStatus } from "../api/types";

export interface SelectStateProps {
  /** Valor seleccionado. "" = sin selección (válido si `includeNone`). */
  value: PlanStatus | "";
  onChange: (value: PlanStatus | "") => void;
  /** Si true, muestra una opción "ninguna" arriba (filtros opcionales).
   *  Default false — para forms donde status es requerido. */
  includeNone?: boolean;
  /** Texto de la opción "ninguna" (ej. "Todos" en filtros). Default "Todos". */
  noneLabel?: string;
  label?: string;
  description?: string;
  isRequired?: boolean;
  isDisabled?: boolean;
  ariaLabel?: string;
}

/** Selector estandarizado de PlanStatus. Cubre los 8 estados:
 *  draft, open, in_progress, ready_review, need_human, done, fixed, cancelled. */
export function SelectState({
  value, onChange,
  includeNone = false,
  noneLabel = "Todos",
  label = "Estado",
  description,
  isRequired = false,
  isDisabled = false,
  ariaLabel,
}: SelectStateProps) {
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
        const k = Array.from(keys)[0] as PlanStatus | "" | undefined;
        onChange((k ?? "") as PlanStatus | "");
      }}
      aria-label={ariaLabel ?? label}
    >
      <>
        {includeNone && <SelectItem key="">{noneLabel}</SelectItem>}
        {PLAN_STATUS_VALUES.map((s) => (
          <SelectItem key={s} textValue={PLAN_STATUS_LABELS[s]}>
            {PLAN_STATUS_LABELS[s]}
          </SelectItem>
        ))}
      </>
    </Select>
  );
}
