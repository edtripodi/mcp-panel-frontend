import { Bug, GitBranch, Wrench } from "lucide-react";

export type BugsTab = "list" | "autofix" | "pipeline";

export interface BugsTabsNavProps {
  value: BugsTab;
  onChange: (next: BugsTab) => void;
  /** Counters por tab. `undefined` (o key ausente) = no se pinta el badge
   *  (loading o el dato no llegó). `0` sí se pinta — indica que la vista
   *  está vacía. */
  counts?: Partial<Record<BugsTab, number>>;
}

/** Segmented control de la página /bugs: listado, panel del bot de auto-fix
 *  (FixJob, para bugs simples) y pipeline (triage/design/feature, para bugs
 *  complex). Mismo estilo visual que PlansViewTabs (border-b underline). */
export function BugsTabsNav({ value, onChange, counts }: BugsTabsNavProps) {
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
        count={counts?.list}
      >
        Listado
      </TabBtn>
      <TabBtn
        active={value === "autofix"}
        onClick={() => onChange("autofix")}
        icon={<Wrench size={14} />}
        count={counts?.autofix}
      >
        Auto-fix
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
