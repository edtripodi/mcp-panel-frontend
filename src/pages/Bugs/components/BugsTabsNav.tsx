import { Bug, Wrench } from "lucide-react";

export type BugsTab = "list" | "autofix";

export interface BugsTabsNavProps {
  value: BugsTab;
  onChange: (next: BugsTab) => void;
}

/** Segmented control de la página /bugs: listado vs panel de auto-fix.
 *  Mismo estilo visual que PlansViewTabs (border-b underline) para
 *  mantener consistencia con el resto de la app. */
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
