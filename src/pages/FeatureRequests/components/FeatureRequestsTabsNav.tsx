import { GitBranch, Lightbulb } from "lucide-react";

export type FeatureRequestsTab = "list" | "pipeline";

const VALID_TABS: readonly FeatureRequestsTab[] = ["list", "pipeline"];

export const DEFAULT_FR_TAB: FeatureRequestsTab = "list";

export function parseFeatureRequestsTab(raw: string | null): FeatureRequestsTab {
  return VALID_TABS.includes(raw as FeatureRequestsTab)
    ? (raw as FeatureRequestsTab)
    : DEFAULT_FR_TAB;
}

export interface FeatureRequestsTabsNavProps {
  value: FeatureRequestsTab;
  onChange: (next: FeatureRequestsTab) => void;
  /** Counters por tab. `undefined` (o key ausente) = no se pinta el badge
   *  (loading o el dato no llegó). `0` sí se pinta — indica que la vista
   *  está vacía. */
  counts?: Partial<Record<FeatureRequestsTab, number>>;
}

/** Segmented control de `/feature-requests`: listado y bandejas del pipeline.
 *  Mismo estilo visual que `BugsTabsNav` y `PlansViewTabs` (border-b underline).
 *
 *  **No hay tab de métricas globales.** Las métricas agregadas del pipeline
 *  (costo, tiempo, desglose por etapa/servicio/modelo) viven en
 *  `/infraestructura?stack=pipeline`, que es donde corresponden. Acá las
 *  métricas son **por corrida**: salen del botón "Ver detalle" de cada job.
 *
 *  La tab Pipeline es **cross-kind** a propósito: absorbió la página top-level
 *  `/pipeline`, así que también es el único acceso a los jobs de `bug` y
 *  `directive`. Scopearla a `feature_request` los dejaría sin UI. */
export function FeatureRequestsTabsNav({
  value, onChange, counts,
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
