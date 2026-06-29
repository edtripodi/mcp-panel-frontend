import { PLAN_STATUS_LABELS } from "../api/labels";
import { PLAN_STATUS_VALUES, type PlanStatus } from "../api/types";
import { Selector } from "./Selector";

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

interface StateItem { value: PlanStatus; label: string }

const ITEMS: StateItem[] = PLAN_STATUS_VALUES.map((s) => ({
  value: s, label: PLAN_STATUS_LABELS[s],
}));

/** Selector estandarizado de PlanStatus. Cubre los 10 estados:
 *  draft, triaging, open, in_progress, ready_review, need_human,
 *  answered, done, fixed, cancelled. */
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
    <Selector<StateItem>
      items={ITEMS}
      getKey={(i) => i.value}
      getPrimary={(i) => i.label}
      searchable={false}
      value={value}
      onChange={(v) => onChange((v ?? "") as PlanStatus | "")}
      includeNone={includeNone}
      noneLabel={noneLabel}
      label={label}
      description={description}
      isRequired={isRequired}
      isDisabled={isDisabled}
      ariaLabel={ariaLabel}
    />
  );
}
