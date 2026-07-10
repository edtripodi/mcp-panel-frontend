import { ClipboardList, GitBranch } from "lucide-react";

export type PlansPageTab = "list" | "pipeline";

export interface PlansPageTabsNavProps {
  value: PlansPageTab;
  onChange: (next: PlansPageTab) => void;
}

/** Segmented control de la página /plans: listado (planes tipo `plan|task`)
 *  vs pipeline (triage → design → feature). El pipeline solo aplica a
 *  bugs/feature_requests hoy, pero se incluye acá por consistencia visual
 *  con `/bugs`, `/feature-requests` y `/directives` — el vacío es informativo
 *  ("no hay pipeline abierto sobre plans/tasks"). */
export function PlansPageTabsNav({
  value, onChange,
}: PlansPageTabsNavProps) {
  return (
    <nav
      role="tablist"
      aria-label="Vista de plans"
      className="flex flex-wrap gap-1 border-b border-divider"
    >
      <TabBtn
        active={value === "list"}
        onClick={() => onChange("list")}
        icon={<ClipboardList size={14} />}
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
