import type { PlansView } from "../types/filters";

export interface PlansViewTabsProps {
  value: PlansView;
  onChange: (next: PlansView) => void;
}

/** Segmented control entre planes activos, finalizados y mis urgentes.
 *  Cada uno cambia el data source y/o el filtro aplicado en la tabla. */
export function PlansViewTabs({ value, onChange }: PlansViewTabsProps) {
  return (
    <nav
      role="tablist"
      aria-label="Vista de plans"
      className="flex flex-wrap gap-1 border-b border-divider"
    >
      <ViewTab
        active={value === "active"}
        onClick={() => onChange("active")}
      >
        Activos
      </ViewTab>
      <ViewTab
        active={value === "finalized"}
        onClick={() => onChange("finalized")}
      >
        Finalizados
      </ViewTab>
      <ViewTab
        active={value === "mine_urgent"}
        onClick={() => onChange("mine_urgent")}
      >
        Mis urgentes
      </ViewTab>
      <ViewTab
        active={value === "mine_overdue"}
        onClick={() => onChange("mine_overdue")}
      >
        Mis vencidos
      </ViewTab>
    </nav>
  );
}

function ViewTab({
  active, onClick, children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={
        "min-h-11 px-4 text-sm transition border-b-2 " + (
          active
            ? "border-primary text-primary font-medium"
            : "border-transparent text-default-500 hover:text-foreground"
        )
      }
    >
      {children}
    </button>
  );
}
