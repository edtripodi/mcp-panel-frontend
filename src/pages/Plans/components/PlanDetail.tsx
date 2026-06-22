import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { mcp } from "../../../api/managementClient";
import type { PlanFull } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { PlanDetailHeader } from "./PlanDetailHeader";
import { PlanBodyTab } from "./tabs/PlanBodyTab";
import { PlanCommitsTab } from "./tabs/PlanCommitsTab";
import { PlanEventsTab } from "./tabs/PlanEventsTab";
import { PlanFixJobsTab } from "./tabs/PlanFixJobsTab";
import { PlanSubplansTab } from "./tabs/PlanSubplansTab";
import { PlanTimeTab } from "./tabs/PlanTimeTab";

// Regla 18: componente agnóstico al contenedor. Header + tabs + footer slot;
// el consumidor decide el envoltorio (Modal, Drawer, página, etc.).

type TabKey =
  | "body" | "events" | "commits" | "subplans" | "time" | "fix_jobs";

interface TabDef {
  key: TabKey;
  label: string;
}

const BASE_TABS: TabDef[] = [
  { key: "body", label: "Body" },
  { key: "events", label: "Eventos" },
  { key: "commits", label: "Commits" },
  { key: "subplans", label: "Sub-plans" },
  { key: "time", label: "Tiempo" },
];

/** Tab "Auto-fix" sólo aplica a bugs sobre backends (el pipeline auto_fix
 *  pivota sobre `kind=bug` + `scope_type=service`). Para otros plans no
 *  hay corridas del bot que mostrar. */
function buildTabs(plan: PlanFull): TabDef[] {
  const tabs = [...BASE_TABS];
  if (plan.kind === "bug" && plan.scope_type === "service") {
    tabs.push({ key: "fix_jobs", label: "Auto-fix" });
  }
  return tabs;
}

/** Render-prop o nodo estático para el slot inferior. Si es función, recibe
 *  el plan ya resuelto — útil para que `PlanActions` consuma sus campos sin
 *  duplicar el fetch. */
export type PlanDetailFooterSlot =
  | ReactNode
  | ((plan: PlanFull) => ReactNode);

export interface PlanDetailProps {
  planId: number;
  /** Slot opcional renderizado en la barra inferior. El contenedor decide qué
   *  botones meter (cerrar, claim, link sprint, etc.). Si no se pasa, no se
   *  renderiza la barra. */
  footerSlot?: PlanDetailFooterSlot;
  /** Si está presente, las filas de sub-plans muestran un botón para
   *  navegar al sub-plan dentro del mismo contenedor. */
  onOpenSub?: (subPlanId: number) => void;
}

export function PlanDetail({ planId, footerSlot, onOpenSub }: PlanDetailProps) {
  const { data: plan, isLoading, error } = useQuery({
    queryKey: ["getPlan", planId],
    queryFn: async () => (
      await mcp.get<PlanFull>(`/api/management/plans/${planId}`)
    ).data,
  });

  // Regla 6: estado único — un useState para la tab activa.
  const [activeTab, setActiveTab] = useState<TabKey>("body");

  if (isLoading) {
    return (
      <div className="p-6">
        <Spinner size="sm" label="Cargando plan…" />
      </div>
    );
  }
  if (error || !plan) {
    return (
      <div className="p-6">
        <ApiErrorMessage error={error ?? new Error("Plan no encontrado.")} />
      </div>
    );
  }

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <div className="flex-shrink-0">
        <PlanDetailHeader plan={plan} />
      </div>

      <nav
        role="tablist"
        className="flex flex-wrap gap-1 border-b border-divider px-4 md:px-6 flex-shrink-0"
      >
        {buildTabs(plan).map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={activeTab === t.key}
            onClick={() => setActiveTab(t.key)}
            className={
              "min-h-11 px-3 text-sm transition border-b-2 " + (
                activeTab === t.key
                  ? "border-primary text-primary font-medium"
                  : "border-transparent text-default-500 hover:text-foreground"
              )
            }
          >
            {t.label}
          </button>
        ))}
      </nav>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6">
        {/* Wrapper con min-h-full: garantiza que el contenido de cada tab
            ocupe todo el alto disponible del main, aún cuando el contenido
            es corto (los items aparecen alineados arriba y abajo queda el
            espacio vacío, no se colapsa el área). */}
        <div className="min-h-full">
          {activeTab === "body" && <PlanBodyTab body_md={plan.body_md} />}
          {activeTab === "events" && <PlanEventsTab planId={plan.id} />}
          {activeTab === "commits" && <PlanCommitsTab planId={plan.id} />}
          {activeTab === "subplans" && (
            <PlanSubplansTab subPlans={plan.children} onOpenSub={onOpenSub} />
          )}
          {activeTab === "time" && <PlanTimeTab planId={plan.id} />}
          {activeTab === "fix_jobs" && <PlanFixJobsTab plan={plan} />}
        </div>
      </main>

      {footerSlot && (
        <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
          {typeof footerSlot === "function" ? footerSlot(plan) : footerSlot}
        </footer>
      )}
    </div>
  );
}
