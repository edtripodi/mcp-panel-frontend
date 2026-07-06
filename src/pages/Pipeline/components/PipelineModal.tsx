import { Modal, ModalContent } from "@heroui/modal";
import type { PipelineModalView } from "../types/modalView";
import { DesignJobDetail } from "./DesignJobDetail";
import { FeatureJobDetail } from "./FeatureJobDetail";
import { TriageJobDetail } from "./TriageJobDetail";
import { DesignAnswerForm } from "./forms/DesignAnswerForm";
import { DesignApproveForm } from "./forms/DesignApproveForm";
import { FeatureAnswerForm } from "./forms/FeatureAnswerForm";
import { FeatureApproveMergeForm } from "./forms/FeatureApproveMergeForm";
import { FeatureRequeueForm } from "./forms/FeatureRequeueForm";

export interface PipelineModalProps {
  view: PipelineModalView;
  onClose: () => void;
  /** Pivotea a otro view sobre el mismo job (detalle → acción → detalle). */
  onSetView: (next: PipelineModalView) => void;
}

/** Modal único de /pipeline — switchea contenido según `view.kind`
 *  (CLAUDE.md regla 6). Renderer tonto: no fetchea (cada detalle resuelve su
 *  job por id). Las acciones vuelven al detalle al cerrar. */
export function PipelineModal({ view, onClose, onSetView }: PipelineModalProps) {
  return (
    <Modal
      isOpen={view !== null}
      onClose={onClose}
      size="3xl"
      scrollBehavior="inside"
    >
      <ModalContent className="h-[85vh] flex flex-col overflow-hidden">
        {view?.kind === "triage_detail" && (
          <TriageJobDetail lite={view.job} onClose={onClose} />
        )}
        {view?.kind === "design_detail" && (
          <DesignJobDetail
            lite={view.job}
            onClose={onClose}
            onOpenAction={onSetView}
          />
        )}
        {view?.kind === "feature_detail" && (
          <FeatureJobDetail
            lite={view.job}
            onClose={onClose}
            onOpenAction={onSetView}
          />
        )}

        {view?.kind === "design_answer" && (
          <DesignAnswerForm
            job={view.job}
            onSuccess={onClose}
            onCancel={() => onSetView({ kind: "design_detail", job: view.job })}
          />
        )}
        {view?.kind === "design_approve" && (
          <DesignApproveForm
            job={view.job}
            onSuccess={onClose}
            onCancel={() => onSetView({ kind: "design_detail", job: view.job })}
          />
        )}
        {view?.kind === "feature_answer" && (
          <FeatureAnswerForm
            job={view.job}
            onSuccess={onClose}
            onCancel={() => onSetView({ kind: "feature_detail", job: view.job })}
          />
        )}
        {view?.kind === "feature_merge" && (
          <FeatureApproveMergeForm
            job={view.job}
            onSuccess={onClose}
            onCancel={() => onSetView({ kind: "feature_detail", job: view.job })}
          />
        )}
        {view?.kind === "feature_requeue" && (
          <FeatureRequeueForm
            job={view.job}
            onSuccess={onClose}
            onCancel={() => onSetView({ kind: "feature_detail", job: view.job })}
          />
        )}
      </ModalContent>
    </Modal>
  );
}
