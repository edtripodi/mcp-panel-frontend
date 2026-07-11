import { Workflow } from "lucide-react";
import type {
  DesignJob, FeatureJob, TriageJob,
} from "../../../api/types";
import { DesignJobDetail } from "../../Pipeline/components/DesignJobDetail";
import { FeatureJobDetail } from "../../Pipeline/components/FeatureJobDetail";
import { TriageJobDetail } from "../../Pipeline/components/TriageJobDetail";
import type { PipelineModalView } from "../../Pipeline/types/modalView";

export type PipelineDetailSelection =
  | { kind: "triage"; job: TriageJob }
  | { kind: "design"; job: DesignJob }
  | { kind: "feature"; job: FeatureJob }
  | null;

/** Modo de operación del panel — controla la superficie accionable de los
 *  JobDetail. `"management"` muestra los botones de acción del footer
 *  (answer / approve / requeue) — se usa desde `/bugs > Pipeline` y
 *  `/feature-requests > Pipeline`. `"audit"` los oculta — se usa desde
 *  `/sandbox?view=pipeline`, que es la vista de auditoría del pipeline
 *  (infra/workers/branches). */
export type PipelineDetailVariant = "management" | "audit";

export interface PipelineDetailPanelProps {
  selection: PipelineDetailSelection;
  onClose: () => void;
  onOpenAction: (view: PipelineModalView) => void;
  /** Abre el modal de detalle del plan asociado al job. Propaga al chip
   *  clickeable del header + al `JobPlanSummary` del body. */
  onOpenPlan?: (planId: number) => void;
  variant?: PipelineDetailVariant;
}

/** Panel derecho del layout master-detail. Renderiza el detail component
 *  correspondiente al `kind` seleccionado (delegando a los tres detail
 *  existentes en `pages/Pipeline/`), o un placeholder cuando el user no
 *  eligió job. `variant` propaga a los detail cuáles botones renderizar. */
export function PipelineDetailPanel(
  {
    selection, onClose, onOpenAction, onOpenPlan, variant = "management",
  }: PipelineDetailPanelProps,
) {
  if (selection == null) {
    return <EmptyState />;
  }
  if (selection.kind === "triage") {
    return (
      <TriageJobDetail
        lite={selection.job}
        onClose={onClose}
        onOpenPlan={onOpenPlan}
      />
    );
  }
  if (selection.kind === "design") {
    return (
      <DesignJobDetail
        lite={selection.job}
        onClose={onClose}
        onOpenAction={onOpenAction}
        onOpenPlan={onOpenPlan}
        variant={variant}
      />
    );
  }
  return (
    <FeatureJobDetail
      lite={selection.job}
      onClose={onClose}
      onOpenAction={onOpenAction}
      onOpenPlan={onOpenPlan}
      variant={variant}
    />
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center h-full min-h-0 gap-2 p-6 text-center">
      <Workflow size={40} className="text-default-300" aria-hidden />
      <p className="text-sm text-foreground">Elegí una corrida para ver el detalle</p>
      <p className="text-xs text-default-500 max-w-xs">
        En la barra izquierda cambiás entre Triage / Diseño / Feature. La lista se
        filtra por los criterios de arriba.
      </p>
    </div>
  );
}
