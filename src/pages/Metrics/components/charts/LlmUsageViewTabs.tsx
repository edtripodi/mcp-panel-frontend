export type LlmUsageDisplayMode = "chart" | "table";

export const LLM_USAGE_MODE_LABELS: Record<LlmUsageDisplayMode, string> = {
  chart: "Top 10",
  table: "Tabla completa",
};

export interface LlmUsageViewTabsProps {
  value: LlmUsageDisplayMode;
  onChange: (next: LlmUsageDisplayMode) => void;
}

/** Segmented Barras/Tabla — mismo patrón que `TimeTabs` y
 *  `ActivityHeatmapTabs`. Default de la view = "chart". */
export function LlmUsageViewTabs({ value, onChange }: LlmUsageViewTabsProps) {
  const modes: LlmUsageDisplayMode[] = ["chart", "table"];
  return (
    <nav
      role="tablist"
      aria-label="Modo de visualización del uso LLM"
      className="flex flex-wrap gap-1 border-b border-divider"
    >
      {modes.map((m) => (
        <ViewTab
          key={m}
          active={value === m}
          onClick={() => onChange(m)}
        >
          {LLM_USAGE_MODE_LABELS[m]}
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
