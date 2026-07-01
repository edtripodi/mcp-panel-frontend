import { Button, ButtonGroup } from "@heroui/button";

export type GroupByMode = "none" | "scope" | "team" | "sprint";

const OPTIONS: ReadonlyArray<{ value: GroupByMode; label: string }> = [
  { value: "none", label: "Ninguno" },
  { value: "scope", label: "Scope" },
  { value: "team", label: "Team" },
  { value: "sprint", label: "Sprint" },
];

export interface GroupBySelectorProps {
  value: GroupByMode;
  onChange: (next: GroupByMode) => void;
}

/** Segmented control para pivotear la tabla de Feature requests por scope,
 *  team asignado o sprint. `none` = lista plana (comportamiento por defecto). */
export function GroupBySelector({ value, onChange }: GroupBySelectorProps) {
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="text-xs text-default-500">Agrupar por</span>
      <ButtonGroup size="sm" variant="bordered">
        {OPTIONS.map((opt) => {
          const active = opt.value === value;
          return (
            <Button
              key={opt.value}
              color={active ? "primary" : "default"}
              variant={active ? "flat" : "bordered"}
              onPress={() => onChange(opt.value)}
              aria-pressed={active}
            >
              {opt.label}
            </Button>
          );
        })}
      </ButtonGroup>
    </div>
  );
}
