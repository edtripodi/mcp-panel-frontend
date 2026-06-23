import { PLAN_KIND_LABELS } from "../api/labels";
import { PLAN_KIND_VALUES, type PlanKind } from "../api/types";
import { Selector } from "./Selector";

interface BaseProps {
  label?: string;
  description?: string;
  isRequired?: boolean;
  isDisabled?: boolean;
  ariaLabel?: string;
  /** Kinds a ocultar de la lista de opciones. Útil para filtros en vistas
   *  que no aceptan cierto kind (ej. /plans esconde 'bug'). */
  hiddenKinds?: PlanKind[];
}

interface SingleProps extends BaseProps {
  multi?: false;
  value: PlanKind | "";
  onChange: (value: PlanKind | "") => void;
  /** Si true, muestra opción "Todos" arriba. Default false (para forms
   *  required). */
  includeNone?: boolean;
  noneLabel?: string;
}

interface MultiProps extends BaseProps {
  multi: true;
  value: PlanKind[];
  onChange: (value: PlanKind[]) => void;
}

export type SelectTipoPlanProps = SingleProps | MultiProps;

interface TipoPlanItem { value: PlanKind; label: string }

const ALL_ITEMS: TipoPlanItem[] = PLAN_KIND_VALUES.map((k) => ({
  value: k, label: PLAN_KIND_LABELS[k],
}));

/** Selector estandarizado de PlanKind (directive/plan/task/bug). Soporta
 *  single (forms required) o multi (filtros con chips). */
export function SelectTipoPlan(props: SelectTipoPlanProps) {
  const {
    label = "Tipo", description,
    isDisabled = false, ariaLabel, hiddenKinds,
  } = props;

  const items = hiddenKinds && hiddenKinds.length > 0
    ? ALL_ITEMS.filter((i) => !hiddenKinds.includes(i.value))
    : ALL_ITEMS;

  if (props.multi) {
    return (
      <Selector<TipoPlanItem>
        multi
        items={items}
        getKey={(i) => i.value}
        getPrimary={(i) => i.label}
        searchable={false}
        value={props.value}
        onChange={(vals) => props.onChange(vals as PlanKind[])}
        label={label}
        description={description}
        isDisabled={isDisabled}
        ariaLabel={ariaLabel}
      />
    );
  }

  const {
    value, onChange, includeNone = false, noneLabel = "Todos",
    isRequired = false,
  } = props;

  return (
    <Selector<TipoPlanItem>
      items={items}
      getKey={(i) => i.value}
      getPrimary={(i) => i.label}
      searchable={false}
      value={value}
      onChange={(v) => onChange((v ?? "") as PlanKind | "")}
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
