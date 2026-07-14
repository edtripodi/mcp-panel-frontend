import type { PipelineModalView } from "../types/modalView";
import { DesignJobDetail } from "./DesignJobDetail";
import { FeatureJobDetail } from "./FeatureJobDetail";
import { TriageJobDetail } from "./TriageJobDetail";
import { DesignAnswerForm } from "./forms/DesignAnswerForm";
import { DesignApproveForm } from "./forms/DesignApproveForm";
import { FeatureAnswerForm } from "./forms/FeatureAnswerForm";
import { FeatureApproveMergeForm } from "./forms/FeatureApproveMergeForm";
import { FeatureRequeueForm } from "./forms/FeatureRequeueForm";

export interface PipelineModalBodyProps {
  view: PipelineModalView;
  onClose: () => void;
  onSetView: (next: PipelineModalView) => void;
  /** Abre el modal de detalle del plan asociado — sólo se propaga a los
   *  *JobDetail que lo aceptan (Design/Feature). Sin este handler, el chip
   *  del plan queda estático. */
  onOpenPlan?: (planId: number) => void;
}

/** Renderiza el detalle de un job del pipeline o el form de una acción
 *  (answer/approve/merge/requeue). Es content-only — no incluye `<Modal>`
 *  wrapper. Se reusa desde `PipelineModal` (en /pipeline) y desde
 *  `PipelineJobEmbed` (embebido en PlansModal cuando el chooser elige
 *  "Abrir aquí"). */
export function PipelineModalBody({
  view, onClose, onSetView, onOpenPlan,
}: PipelineModalBodyProps) {
  if (!view) return null;
  switch (view.kind) {
    case "triage_detail":
      return <TriageJobDetail lite={view.job} onClose={onClose} />;
    case "design_detail":
      return (
        <DesignJobDetail
          lite={view.job}
          onClose={onClose}
          onOpenAction={onSetView}
          onOpenPlan={onOpenPlan}
        />
      );
    case "feature_detail":
      return (
        <FeatureJobDetail
          lite={view.job}
          onClose={onClose}
          onOpenAction={onSetView}
          onOpenPlan={onOpenPlan}
        />
      );
    case "design_answer":
      return (
        <DesignAnswerForm
          job={view.job}
          onSuccess={onClose}
          onCancel={() => onSetView({ kind: "design_detail", job: view.job })}
        />
      );
    case "design_approve":
      return (
        <DesignApproveForm
          job={view.job}
          onSuccess={onClose}
          onCancel={() => onSetView({ kind: "design_detail", job: view.job })}
        />
      );
    case "feature_answer":
      return (
        <FeatureAnswerForm
          job={view.job}
          onSuccess={onClose}
          onCancel={() => onSetView({ kind: "feature_detail", job: view.job })}
        />
      );
    case "feature_merge":
      return (
        <FeatureApproveMergeForm
          job={view.job}
          onSuccess={onClose}
          onCancel={() => onSetView({ kind: "feature_detail", job: view.job })}
        />
      );
    case "feature_requeue":
      return (
        <FeatureRequeueForm
          job={view.job}
          onSuccess={onClose}
          onCancel={() => onSetView({ kind: "feature_detail", job: view.job })}
        />
      );
  }
}
