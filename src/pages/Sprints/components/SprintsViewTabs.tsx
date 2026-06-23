import type { SprintsView } from "../types/filters";

export interface SprintsViewTabsProps {
  value: SprintsView;
  onChange: (next: SprintsView) => void;
}

export function SprintsViewTabs({ value, onChange }: SprintsViewTabsProps) {
  return (
    <nav
      role="tablist"
      aria-label="Vista de sprints"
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
