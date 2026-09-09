import { Modal, ModalContent } from "@heroui/modal";
import { BarChart3, Workflow } from "lucide-react";
import { useEffect, useState } from "react";
import type { PipelineJob } from "../../Sandbox/components/CompactJobCard";
import { PipelineDetailPanel } from "../../Sandbox/components/PipelineDetailPanel";
import type { PipelineDetailVariant } from "../../Sandbox/components/PipelineDetailPanel";
import type { PipelineModalView } from "../types/modalView";
import { PipelineJobRunMetrics } from "./PipelineJobRunMetrics";

type DetailTab = "run" | "metrics";

export interface PipelineJobDetailModalProps {
  /** Job seleccionado — `null` cierra el modal. */
  selection: PipelineJob | null;
  onClose: () => void;
  /** Sube al padre para abrir el `PipelineModal` de acción
   *  (design_approve / feature_merge / feature_requeue). Se apila encima. */
  onOpenAction: (view: PipelineModalView) => void;
  /** Sube al padre para abrir el modal del plan asociado (`PlansModal` con
   *  `view={kind:"detail", planId}`). Se apila encima. */
  onOpenPlan?: (planId: number) => void;
  variant?: PipelineDetailVariant;
}

/** Modal de detalle de una corrida del pipeline, abierto con "Ver detalle".
 *  Dos pestañas:
 *
 *  - **Corrida** — `PipelineDetailPanel`, que delega en el detail de la etapa
 *    (triage / diseño / feature) con sus acciones.
 *  - **Métricas** — costo, tiempo y desglose por etapa del ticket
 *    (`/pipeline/runs/{plan_id}`). Es el equivalente a lo que
 *    `FixJobDetailModal` hace para el auto-fixer de bugs.
 *
 *  **Por qué pestañas y no una sección más abajo**: los tres detail panels
 *  ocupan el alto completo y tienen scroll interno con footer de acciones
 *  pegado abajo. Apilarles un bloque debajo rompe ese layout y deja el footer
 *  flotando en el medio del scroll. Con pestañas cada panel conserva su alto.
 *
 *  Stacking pattern:
 *  - Layer 1 (este modal): abre desde "Ver detalle" de la tabla/cards.
 *  - Layer 2: `PipelineModal` (acciones) o `PlansModal` (detalle plan),
 *    ambos gestionados por el padre — se apilan encima sin desmontar este. */
export function PipelineJobDetailModal({
  selection, onClose, onOpenAction, onOpenPlan, variant = "management",
}: PipelineJobDetailModalProps) {
  const [tab, setTab] = useState<DetailTab>("run");

  // Cambiar de job vuelve a "Corrida". Sin esto, abrir otro job te deja en la
  // pestaña que dejaste abierta en el anterior, que rara vez es lo que
  // querías al clickear "Ver detalle".
  const jobId = selection?.job.id ?? null;
  useEffect(() => { setTab("run"); }, [jobId]);

  const planId = selection?.job.plan_id ?? null;

  return (
    <Modal
      isOpen={selection !== null}
      onClose={onClose}
      size="5xl"
      scrollBehavior="inside"
    >
      <ModalContent className="h-[85vh] flex flex-col overflow-hidden">
        {selection && (
          <>
            <nav
              role="tablist"
              aria-label="Detalle de la corrida"
              className="flex gap-1 border-b border-divider px-4 pt-3 flex-shrink-0"
            >
              <TabBtn
                active={tab === "run"}
                onClick={() => setTab("run")}
                icon={<Workflow size={14} />}
              >
                Corrida
              </TabBtn>
              <TabBtn
                active={tab === "metrics"}
                onClick={() => setTab("metrics")}
                icon={<BarChart3 size={14} />}
              >
                Métricas
              </TabBtn>
            </nav>

            <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
              {tab === "run" ? (
                <PipelineDetailPanel
                  selection={selection}
                  onClose={onClose}
                  onOpenAction={onOpenAction}
                  onOpenPlan={onOpenPlan}
                  variant={variant}
                />
              ) : (
                <div className="flex-1 min-h-0 overflow-y-auto">
                  {/* `key={planId}`: sin esto, pasar de un job a otro reusa la
                      instancia y arrastra el modo de waterfall del anterior. */}
                  {planId != null && (
                    <PipelineJobRunMetrics key={planId} planId={planId} />
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </ModalContent>
    </Modal>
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
        "min-h-10 px-3 text-sm transition border-b-2 inline-flex items-center gap-1.5 " + (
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
