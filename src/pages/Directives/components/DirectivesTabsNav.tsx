import { GitBranch, Megaphone } from "lucide-react";

export type DirectivesTab = "list" | "pipeline";

export interface DirectivesTabsNavProps {
  value: DirectivesTab;
  onChange: (next: DirectivesTab) => void;
}

/** Segmented control de la página /directives: listado (planes tipo
 *  `directive` — integraciones BE → FE) vs pipeline (triage → design →
 *  feature del auto-fixer). Las directivas propiamente dichas no van por
 *  el pipeline hoy, pero incluimos la tab por consistencia con /plans,
 *  /bugs y /feature-requests. */
export function DirectivesTabsNav({
  value, onChange,
}: DirectivesTabsNavProps) {
  return (
    <nav
      role="tablist"
      aria-label="Vista de directivas"
      className="flex flex-wrap gap-1 border-b border-divider"
    >
      <TabBtn
        active={value === "list"}
        onClick={() => onChange("list")}
        icon={<Megaphone size={14} />}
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
