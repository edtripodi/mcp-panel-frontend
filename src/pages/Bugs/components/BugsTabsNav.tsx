import { Bug, GitBranch, Wrench } from "lucide-react";

export type BugsTab = "list" | "autofix" | "pipeline";

export interface BugsTabsNavProps {
  value: BugsTab;
  onChange: (next: BugsTab) => void;
}

/** Segmented control de la página /bugs: listado, panel del bot de auto-fix
 *  (FixJob, para bugs simples) y pipeline (triage/design/feature, para bugs
 *  complex). Mismo estilo visual que PlansViewTabs (border-b underline). */
export function BugsTabsNav({ value, onChange }: BugsTabsNavProps) {
  return (
    <nav
      role="tablist"
      aria-label="Vista de bugs"
      className="flex flex-wrap gap-1 border-b border-divider"
    >
      <TabBtn
        active={value === "list"}
        onClick={() => onChange("list")}
        icon={<Bug size={14} />}
      >
        Listado
      </TabBtn>
      <TabBtn
        active={value === "autofix"}
        onClick={() => onChange("autofix")}
        icon={<Wrench size={14} />}
      >
        Auto-fix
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
