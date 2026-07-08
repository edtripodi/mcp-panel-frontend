export type ActivityHeatmapView = "total" | "por_dev";

export const ACTIVITY_HEATMAP_VIEW_LABELS: Record<ActivityHeatmapView, string> = {
  total: "Total",
  por_dev: "Desglose por dev",
};

export interface ActivityHeatmapTabsProps {
  value: ActivityHeatmapView;
  onChange: (next: ActivityHeatmapView) => void;
  /** Cuando el request fija `dev_email`, el backend devuelve `by_dev: []`
   *  y el desglose no tiene sentido. Ocultamos el tab en ese caso. */
  showPorDev: boolean;
}

export function ActivityHeatmapTabs({
  value,
  onChange,
  showPorDev,
}: ActivityHeatmapTabsProps) {
  const views: ActivityHeatmapView[] = showPorDev
    ? ["total", "por_dev"]
    : ["total"];
  return (
    <nav
      role="tablist"
      aria-label="Vista de heatmap de actividad"
      className="flex flex-wrap gap-1 border-b border-divider"
    >
      {views.map((v) => (
        <ViewTab
          key={v}
          active={value === v}
          onClick={() => onChange(v)}
        >
          {ACTIVITY_HEATMAP_VIEW_LABELS[v]}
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
