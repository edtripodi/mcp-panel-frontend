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
import { PlanFeatureFlowTab } from "./tabs/PlanFeatureFlowTab";
import { PlanProgressTab } from "./tabs/PlanProgressTab";
import { PlanSubplansTab } from "./tabs/PlanSubplansTab";
import { PlanTimeTab } from "./tabs/PlanTimeTab";

// Regla 18: componente agnóstico al contenedor. Header + tabs + footer slot;
// el consumidor decide el envoltorio (Modal, Drawer, página, etc.).

export type TabKey =
  | "body"
  | "resolucion"
  | "featureflow"
  | "events"
  | "commits"
  | "subplans"
  | "time";

interface TabDef {
  key: TabKey;
  label: string;
}

// La tab "Auto-fix" fue movida a la página /bugs (tab dedicada) y se accede
// al detalle de cada corrida vía modal full-screen. Mantenerla acá duplicaba
// la información y obligaba a drillear: ahora con verla en /bugs > Auto-fix
// alcanza para saber si un bug fue auto-fixeado.
function buildTabs(plan: PlanFull): TabDef[] {
  const progressCount = plan.progress?.length ?? 0;
  const resolucionLabel = progressCount > 0
    ? `Resolución (${progressCount})`
    : "Resolución";
  return [
    { key: "body", label: "Body" },
    { key: "resolucion", label: resolucionLabel },
    // Solo para feature_request: timeline ensamblado del pipeline
    // (feasibility + design + feature). Ver PlanFeatureFlowTab.
    ...(plan.kind === "feature_request"
      ? [{ key: "featureflow" as const, label: "Feature-flow" }]
      : []),
    { key: "events", label: "Eventos" },
    { key: "commits", label: "Commits" },
    { key: "subplans", label: "Sub-plans" },
    { key: "time", label: "Tiempo" },
  ];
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
  /** Tab con la que arranca el modal. Default `"body"`. Si la tab no aplica
   *  al plan (ej. `featureflow` sobre un bug), el efecto de "fallback a body"
   *  se encarga. */
  initialTab?: TabKey;
  /** Callback opcional que consumen las tabs interactivas (ej. Resolución)
   *  cuando el usuario termina una acción y quiere cerrar el contenedor. */
  onCloseContainer?: () => void;
}

export function PlanDetail({
  planId, footerSlot, onOpenSub, initialTab, onCloseContainer,
}: PlanDetailProps) {
  const { data: plan, isLoading, error } = useQuery({
    queryKey: ["getPlan", planId],
    queryFn: async () => (
      await mcp.get<PlanFull>(`/api/management/plans/${planId}`)
    ).data,
  });

  // Regla 6: estado único — un useState para la tab activa.
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab ?? "body");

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

  const tabs = buildTabs(plan);
  // Si `activeTab` ya no aplica al plan actual (ej. venías en "featureflow"
  // y navegaste a un plan que no es feature_request), caemos a "body".
  const effectiveTab: TabKey = tabs.some((t) => t.key === activeTab)
    ? activeTab
    : "body";

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <div className="flex-shrink-0">
        <PlanDetailHeader
          plan={plan}
          onOpenEventsTab={() => setActiveTab("events")}
        />
      </div>

      <nav
        role="tablist"
        className="flex flex-wrap gap-1 border-b border-divider px-4 md:px-6 flex-shrink-0"
      >
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={effectiveTab === t.key}
            onClick={() => setActiveTab(t.key)}
            className={
              "min-h-11 px-3 text-sm transition border-b-2 " + (
                effectiveTab === t.key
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
          {effectiveTab === "body" && <PlanBodyTab body_md={plan.body_md} />}
          {effectiveTab === "resolucion" && (
            <PlanProgressTab
              progress={plan.progress}
              scopeType={plan.scope_type}
              scopeId={plan.scope_id}
              pipeline={plan.pipeline}
              onClose={onCloseContainer}
            />
          )}
          {effectiveTab === "featureflow" && (
            <PlanFeatureFlowTab planId={plan.id} />
          )}
          {effectiveTab === "events" && <PlanEventsTab planId={plan.id} />}
          {effectiveTab === "commits" && <PlanCommitsTab planId={plan.id} />}
          {effectiveTab === "subplans" && (
            <PlanSubplansTab subPlans={plan.children} onOpenSub={onOpenSub} />
          )}
          {effectiveTab === "time" && <PlanTimeTab planId={plan.id} />}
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
