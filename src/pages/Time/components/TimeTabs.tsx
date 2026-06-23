export type TimeView = "stats" | "config";

export const TIME_VIEW_VALUES: readonly TimeView[] = ["stats", "config"];

export const TIME_VIEW_LABELS: Record<TimeView, string> = {
  stats: "Estadísticas",
  config: "Configuración",
};

export interface TimeTabsProps {
  value: TimeView;
  onChange: (next: TimeView) => void;
}

/** Segmented control de "Mi tiempo": split entre estadísticas
 *  (hoy + timesheet semanal) y configuración (TimeWatchConfig). */
export function TimeTabs({ value, onChange }: TimeTabsProps) {
  return (
    <nav
      role="tablist"
      aria-label="Vista de Mi tiempo"
      className="flex flex-wrap gap-1 border-b border-divider"
    >
      {TIME_VIEW_VALUES.map((v) => (
        <ViewTab
          key={v}
          active={value === v}
          onClick={() => onChange(v)}
        >
          {TIME_VIEW_LABELS[v]}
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
