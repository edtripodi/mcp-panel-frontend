import { FileText, GitMerge, Layers, Shuffle } from "lucide-react";
import type { PipelineStageOrAll } from "../hooks/useJobBucketCounts";

export interface PipelineStageTabsProps {
  value: PipelineStageOrAll;
  onChange: (next: PipelineStageOrAll) => void;
  counts?: Partial<Record<PipelineStageOrAll, number>>;
}

/** Primary tab bar de las etapas del pipeline: Todos (cross-etapa) /
 *  Triage / Diseño / Feature. Mismo look underline que el resto de los
 *  tab bars del panel para coherencia visual.
 *
 *  No incluye "Actividad" — ese sub-tab sólo tiene sentido en el
 *  `PipelineView` de auditoría (`/sandbox`), que sigue usando el sidebar
 *  con `PipelineJobsSidebar`. */
export function PipelineStageTabs({
  value, onChange, counts,
}: PipelineStageTabsProps) {
  return (
    <nav
      role="tablist"
      aria-label="Etapa del pipeline"
      className="flex flex-wrap gap-1 border-b border-divider"
    >
      <TabBtn
        active={value === "all"}
        onClick={() => onChange("all")}
        icon={<Layers size={14} />}
        count={counts?.all}
      >
        Todos
      </TabBtn>
      <TabBtn
        active={value === "triage"}
        onClick={() => onChange("triage")}
        icon={<Shuffle size={14} />}
        count={counts?.triage}
      >
        Triage
      </TabBtn>
      <TabBtn
        active={value === "design"}
        onClick={() => onChange("design")}
        icon={<FileText size={14} />}
        count={counts?.design}
      >
        Diseño
      </TabBtn>
      <TabBtn
        active={value === "feature"}
        onClick={() => onChange("feature")}
        icon={<GitMerge size={14} />}
        count={counts?.feature}
      >
        Feature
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
