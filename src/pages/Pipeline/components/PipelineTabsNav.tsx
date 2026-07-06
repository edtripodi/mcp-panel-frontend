import { Activity, FileText, GitMerge, Shuffle } from "lucide-react";

export type PipelineTab = "triage" | "design" | "feature" | "activity";

export interface PipelineTabsNavProps {
  value: PipelineTab;
  onChange: (next: PipelineTab) => void;
}

/** Segmented control de /pipeline: las tres etapas del pipeline de features
 *  + un timeline cross-plan. Mismo estilo (border-b underline) que
 *  BugsTabsNav / PlansViewTabs. */
export function PipelineTabsNav({ value, onChange }: PipelineTabsNavProps) {
  return (
    <nav
      role="tablist"
      aria-label="Etapa del pipeline"
      className="flex flex-wrap gap-1 border-b border-divider"
    >
      <TabBtn
        active={value === "triage"}
        onClick={() => onChange("triage")}
        icon={<Shuffle size={14} />}
      >
        Triage
      </TabBtn>
      <TabBtn
        active={value === "design"}
        onClick={() => onChange("design")}
        icon={<FileText size={14} />}
      >
        Diseño
      </TabBtn>
      <TabBtn
        active={value === "feature"}
        onClick={() => onChange("feature")}
        icon={<GitMerge size={14} />}
      >
        Feature
      </TabBtn>
      <TabBtn
        active={value === "activity"}
        onClick={() => onChange("activity")}
        icon={<Activity size={14} />}
      >
        Actividad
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
