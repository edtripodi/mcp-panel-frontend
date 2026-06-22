import { Chip } from "@heroui/chip";
import { Select, SelectItem } from "@heroui/select";
import { PLAN_KIND_LABELS } from "../api/labels";
import { PLAN_KIND_VALUES, type PlanKind } from "../api/types";

interface BaseProps {
  label?: string;
  description?: string;
  isRequired?: boolean;
  isDisabled?: boolean;
  ariaLabel?: string;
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

/** Selector estandarizado de PlanKind (directive/plan/task/bug). Soporta
 *  single (forms required) o multi (filtros). */
export function SelectTipoPlan(props: SelectTipoPlanProps) {
  const {
    label = "Tipo", description, isDisabled, ariaLabel,
  } = props;

  if (props.multi) {
    return (
      <Select
        size="sm"
        variant="bordered"
        label={label}
        description={description}
        isDisabled={isDisabled}
        selectionMode="multiple"
        selectedKeys={new Set(props.value)}
        onSelectionChange={(keys) => {
          const next = Array.from(keys as Iterable<string>) as PlanKind[];
          props.onChange(next);
        }}
        renderValue={(items) => (
          <div className="flex flex-wrap gap-1">
            {items.map((it) => (
              <Chip key={String(it.key)} size="sm" variant="flat">
                {PLAN_KIND_LABELS[it.key as PlanKind] ?? String(it.key)}
              </Chip>
            ))}
          </div>
        )}
        aria-label={ariaLabel ?? label}
      >
        {PLAN_KIND_VALUES.map((k) => (
          <SelectItem key={k} textValue={PLAN_KIND_LABELS[k]}>
            {PLAN_KIND_LABELS[k]}
          </SelectItem>
        ))}
      </Select>
    );
  }

  const {
    value, onChange, includeNone = false, noneLabel = "Todos",
    isRequired = false,
  } = props;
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
        const k = Array.from(keys)[0] as PlanKind | "" | undefined;
        onChange((k ?? "") as PlanKind | "");
      }}
      aria-label={ariaLabel ?? label}
    >
      <>
        {includeNone && <SelectItem key="">{noneLabel}</SelectItem>}
        {PLAN_KIND_VALUES.map((k) => (
          <SelectItem key={k} textValue={PLAN_KIND_LABELS[k]}>
            {PLAN_KIND_LABELS[k]}
          </SelectItem>
        ))}
      </>
    </Select>
  );
}
