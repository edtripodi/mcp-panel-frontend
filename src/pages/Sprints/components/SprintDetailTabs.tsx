export type SprintDetailTab = "overview" | "manage";

const TABS: { value: SprintDetailTab; label: string }[] = [
  { value: "overview", label: "Resumen" },
  { value: "manage", label: "Gestión" },
];

export interface SprintDetailTabsProps {
  value: SprintDetailTab;
  onChange: (next: SprintDetailTab) => void;
}

/** Segmented control entre el resumen del sprint (período / objetivo /
 *  plans linkeados) y la gestión (events + edit + close/cancel). Mismo
 *  patrón que MetricsViewTabs / PlansViewTabs. */
export function SprintDetailTabs({ value, onChange }: SprintDetailTabsProps) {
  return (
    <nav
      role="tablist"
      aria-label="Vista del sprint"
      className="flex flex-wrap gap-1 border-b border-divider"
    >
      {TABS.map((t) => (
        <ViewTab
          key={t.value}
          active={value === t.value}
          onClick={() => onChange(t.value)}
        >
          {t.label}
        </ViewTab>
      ))}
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
