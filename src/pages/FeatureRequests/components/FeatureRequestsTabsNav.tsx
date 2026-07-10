import { GitBranch, Lightbulb } from "lucide-react";

export type FeatureRequestsTab = "list" | "pipeline";

export interface FeatureRequestsTabsNavProps {
  value: FeatureRequestsTab;
  onChange: (next: FeatureRequestsTab) => void;
}

/** Segmented control de la página /feature-requests: listado (planes tipo
 *  `feature_request`) vs pipeline (triage → design → feature). Mismo estilo
 *  que BugsTabsNav / PlansViewTabs para consistencia visual. */
export function FeatureRequestsTabsNav({
  value, onChange,
}: FeatureRequestsTabsNavProps) {
  return (
    <nav
      role="tablist"
      aria-label="Vista de feature requests"
      className="flex flex-wrap gap-1 border-b border-divider"
    >
      <TabBtn
        active={value === "list"}
        onClick={() => onChange("list")}
        icon={<Lightbulb size={14} />}
      >
        Listado
      </TabBtn>
      <TabBtn
        active={value === "pipeline"}
        onClick={() => onChange("pipeline")}
        icon={<GitBranch size={14} />}
      >
        Pipeline
      </TabBtn>
    </nav>
  );
}

function TabBtn({
  active, onClick, icon, children,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={
        "min-h-11 px-4 text-sm transition border-b-2 inline-flex items-center gap-1.5 " + (
          active
            ? "border-primary text-primary font-medium"
            : "border-transparent text-default-500 hover:text-foreground"
        )
      }
    >
      {icon}
      {children}
    </button>
  );
}
