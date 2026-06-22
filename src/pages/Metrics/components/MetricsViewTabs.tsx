import {
  METRICS_VIEW_LABELS, METRICS_VIEW_VALUES, type MetricsView,
} from "../types/views";

export interface MetricsViewTabsProps {
  value: MetricsView;
  onChange: (next: MetricsView) => void;
}

/** Segmented control entre vistas de Metrics: Por dev / Por team / LLM. */
export function MetricsViewTabs({ value, onChange }: MetricsViewTabsProps) {
  return (
    <nav
      role="tablist"
      aria-label="Vista de métricas"
      className="flex flex-wrap gap-1 border-b border-divider"
    >
      {METRICS_VIEW_VALUES.map((v) => (
        <ViewTab
          key={v}
          active={value === v}
          onClick={() => onChange(v)}
        >
          {METRICS_VIEW_LABELS[v]}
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
