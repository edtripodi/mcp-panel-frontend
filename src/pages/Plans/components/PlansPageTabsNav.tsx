import { ClipboardList, GitBranch } from "lucide-react";

export type PlansPageTab = "list" | "pipeline";

export interface PlansPageTabsNavProps {
  value: PlansPageTab;
  onChange: (next: PlansPageTab) => void;
  counts?: Partial<Record<PlansPageTab, number>>;
}

/** Segmented control de la página /plans: listado (planes tipo `plan|task`)
 *  vs pipeline (triage → design → feature). El pipeline solo aplica a
 *  bugs/feature_requests hoy, pero se incluye acá por consistencia visual
 *  con `/bugs`, `/feature-requests` y `/directives`. */
export function PlansPageTabsNav({
  value, onChange, counts,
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
        count={counts?.list}
      >
        Listado
      </TabBtn>
      <TabBtn
        active={value === "pipeline"}
        onClick={() => onChange("pipeline")}
        icon={<GitBranch size={14} />}
        count={counts?.pipeline}
      >
        Pipeline
      </TabBtn>
    </nav>
  );
}

function TabBtn({
  active, onClick, icon, count, children,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  count: number | undefined;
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
      {count !== undefined && (
        <span
          className={
            "inline-flex items-center justify-center min-w-[1.25rem] h-4 "
            + "px-1 rounded-full text-[10px] font-semibold tabular-nums "
            + (active
              ? "bg-primary/15 text-primary"
              : "bg-default-100 text-default-600")
          }
          aria-label={`${count} items`}
        >
          {count}
        </span>
      )}
    </button>
  );
}
