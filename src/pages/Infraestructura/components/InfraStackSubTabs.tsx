import { Chip } from "@heroui/chip";
import {
  Code2,
  DollarSign,
  Server,
  type LucideIcon,
} from "lucide-react";
import type { InfraStack } from "../types/filters";

interface StackTabDef {
  stack: InfraStack;
  label: string;
  icon: LucideIcon;
}

const STACK_TABS: StackTabDef[] = [
  { stack: "fe", label: "FE", icon: Code2 },
  { stack: "be", label: "BE", icon: Server },
  { stack: "pipeline", label: "Costos", icon: DollarSign },
];

interface Props {
  value: InfraStack;
  onChange: (stack: InfraStack) => void;
  /** Combinaciones (env, stack) implementadas en la fase actual. Las demás
   *  se renderizan disabled con chip "Próximamente". */
  availableStacks: readonly InfraStack[];
}

/** Sub-tabs FE|BE encadenadas al `InfraEnvTabs` — mismo tamaño y forma
 *  (`min-h-11 px-4 text-sm`) para que las 2 navs lean como un breadcrumb
 *  jerárquico continuo. */
export function InfraStackSubTabs({ value, onChange, availableStacks }: Props) {
  return (
    <nav
      role="tablist"
      aria-label="Stack"
      className="flex gap-1 flex-shrink-0"
    >
      {STACK_TABS.map((t) => {
        const Icon = t.icon;
        const isActive = value === t.stack;
        const isAvailable = availableStacks.includes(t.stack);
        return (
          <button
            key={t.stack}
            role="tab"
            type="button"
            aria-selected={isActive}
            disabled={!isAvailable}
            onClick={() => {
              if (isAvailable) onChange(t.stack);
            }}
            className={[
              "min-h-11 px-4 flex items-center gap-2 border-b-2 text-sm transition-colors",
              isActive
                ? "border-primary text-primary"
                : "border-transparent text-default-500",
              isAvailable
                ? "hover:text-foreground hover:border-default-300 cursor-pointer"
                : "opacity-60 cursor-not-allowed",
            ].join(" ")}
          >
            <Icon size={16} />
            {t.label}
            {!isAvailable && (
              <Chip
                size="sm"
                color="default"
                variant="flat"
                className="text-[10px] h-4 px-1"
              >
                Próximamente
              </Chip>
            )}
          </button>
        );
      })}
    </nav>
  );
}
