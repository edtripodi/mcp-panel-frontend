import { Select, SelectItem } from "@heroui/select";

/** Tipos de target conocidos del audit log (otros endpoints también
 *  pueden referirse a estos). Source-of-truth FE: el back acepta strings
 *  libres, pero estos cinco cubren todas las actions registradas. */
export const TARGET_TYPE_VALUES = [
  "membership",
  "team_role",
  "grant",
  "plan",
  "dev",
] as const;

export type TargetType = (typeof TARGET_TYPE_VALUES)[number];

export const TARGET_TYPE_LABELS: Record<TargetType, string> = {
  membership: "Membership",
  team_role: "Team",
  grant: "Grant",
  plan: "Plan",
  dev: "Dev",
};

export function targetTypeLabel(slug: string): string {
  return (TARGET_TYPE_LABELS as Record<string, string>)[slug] ?? slug;
}

export interface SelectTargetTypeProps {
  value: string;
  onChange: (value: string) => void;
  includeNone?: boolean;
  noneLabel?: string;
  label?: string;
  description?: string;
  isRequired?: boolean;
  isDisabled?: boolean;
}

/** Selector estandarizado de target_type. Mismo contrato que el resto:
 *  `includeNone` para filtros, `isRequired` para forms. */
export function SelectTargetType({
  value, onChange,
  includeNone = false,
  noneLabel = "Todos",
  label = "Tipo de target",
  description,
  isRequired = false,
  isDisabled = false,
}: SelectTargetTypeProps) {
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
        const k = Array.from(keys)[0] as string | undefined;
        onChange(k ?? "");
      }}
      aria-label={label}
    >
      <>
        {includeNone && <SelectItem key="">{noneLabel}</SelectItem>}
        {TARGET_TYPE_VALUES.map((t) => (
          <SelectItem key={t} textValue={TARGET_TYPE_LABELS[t]}>
            {TARGET_TYPE_LABELS[t]}
          </SelectItem>
        ))}
      </>
    </Select>
  );
}
