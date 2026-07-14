import { Button } from "@heroui/button";
import { Modal, ModalContent } from "@heroui/modal";
import { PipelineJobEmbed } from "../../Pipeline/components/PipelineJobEmbed";
import type { PlansModalView } from "../types/modalView";
import { PlanActions } from "./PlanActions";
import { PlanAssignForm } from "./PlanAssignForm";
import { FeatureRequestCreateForm } from "./FeatureRequestCreateForm";
import { PlanBugHistoryForm } from "./PlanBugHistoryForm";
import { PlanClaimForAutofixForm } from "./PlanClaimForAutofixForm";
import { PlanClaimOtherForm } from "./PlanClaimOtherForm";
import { PlanCloseForm } from "./PlanCloseForm";
import { PlanCreateForm } from "./PlanCreateForm";
import { PlanDerivateBugForm } from "./PlanDerivateBugForm";
import { PlanDetail } from "./PlanDetail";
import { PipelineChooserForm } from "./PipelineChooserForm";
import { PlanLinkSprintForm } from "./PlanLinkSprintForm";
import { PlanMarkAnsweredForm } from "./PlanMarkAnsweredForm";
import { PlanMarkDuplicateForm } from "./PlanMarkDuplicateForm";
import { PlanMarkNeedHumanForm } from "./PlanMarkNeedHumanForm";
import { PlanMarkReadyReviewForm } from "./PlanMarkReadyReviewForm";
import { PlanReclassifyForm } from "./PlanReclassifyForm";
import { PlanReopenBugForm } from "./PlanReopenBugForm";
import { PlanReportBugForm } from "./PlanReportBugForm";
import {
  PlanRequeueAutofixForm, PlanRequeueAutofixSuccess,
} from "./PlanRequeueAutofixForm";
import { PlanSetDeadlineForm } from "./PlanSetDeadlineForm";
import { PlanSetFixedForm } from "./PlanSetFixedForm";
import { PlanSetPriorityForm } from "./PlanSetPriorityForm";
import { PlanStartWorkForm } from "./PlanStartWorkForm";
import { PlanUpdateForm } from "./PlanUpdateForm";

// Modal único de Plans — switchea contenido según `view.kind`
// (CLAUDE.md regla 6). Es un renderer tonto: no fetchea datos, sólo wrappa.

export interface PlansModalProps {
  view: PlansModalView;
  onClose: () => void;
  /** Cuando el usuario abre un sub-plan desde el detail, o cuando una acción
   *  necesita re-pivotear a otro view sobre el mismo plan. */
  onSetView: (next: PlansModalView) => void;
  /** Callback usado por el chooser `pipeline_chooser` cuando el usuario elige
   *  "Abrir Pipeline": navega a la tab Pipeline top-level de la página con el
   *  plan focuseado. Cada page tiene su propia estrategia (URL vs state), por
   *  eso la delegamos. Si el consumer no lo pasa, la opción queda inerte. */
  onOpenPipelineTab?: (planId: number) => void;
}

function getSize(view: PlansModalView): "md" | "lg" | "2xl" | "3xl" {
  if (!view) return "lg";
  switch (view.kind) {
    case "detail": return "3xl";
    case "pipeline_chooser": return "md";
    case "pipeline_job_detail": return "3xl";
    case "create": return "2xl";
    case "create_feature_request": return "2xl";
    case "update": return "2xl";
    case "cancel": return "2xl";
    case "report_bug": return "2xl";
    case "close": return "2xl";
    case "mark_duplicate": return "2xl";
    case "derivate_bug": return "2xl";
    case "reopen_bug": return "2xl";
    case "mark_ready_review": return "2xl";
    case "mark_need_human": return "2xl";
    case "mark_answered": return "2xl";
    default: return "lg";
  }
}

/** ModalContent siempre es flex-col + overflow-hidden para que el layout
 *  interno (header fijo + main scrolleable + footer fijo) funcione. El
 *  detail forza altura fija (90vh) porque sus tabs cambian alto y queremos
 *  consistencia visual. Los forms quedan auto-sized capeados a 90vh: si el
 *  contenido entra, el modal es chico; si no, scrollea internamente. */
function getContentClass(view: PlansModalView): string {
  const base = "flex flex-col overflow-hidden";
  if (view?.kind === "detail") return `h-[90vh] ${base}`;
  // El JobDetail del pipeline tiene su propio shell alto (header + sub-tabs
  // + main scrolleable + footer sticky). Fijamos altura para que las
  // pestañas internas no colapsen cuando el contenido es corto.
  if (view?.kind === "pipeline_job_detail") return `h-[85vh] ${base}`;
  return `max-h-[90vh] ${base}`;
}

export function PlansModal({
  view, onClose, onSetView, onOpenPipelineTab,
}: PlansModalProps) {
  // Para forms que salen del detail, cerrar las vuelve al detail; para
  // los modales que arrancan desde el header (create/report_bug) cerrar
  // los cierra del todo.
  const closeToDetail = (planId: number) =>
    () => onSetView({ kind: "detail", planId });

  return (
    <Modal
      isOpen={view !== null}
      onClose={onClose}
      size={getSize(view)}
      scrollBehavior="inside"
    >
      <ModalContent className={getContentClass(view)}>
        {view?.kind === "detail" && (
          <PlanDetail
            planId={view.planId}
            initialTab={view.initialTab}
            onOpenSub={(subId) => onSetView({ kind: "detail", planId: subId })}
            onCloseContainer={onClose}
            footerSlot={(plan) => (
              <>
                <PlanActions
                  plan={plan}
                  onOpenAction={(kind) => onSetView({ kind, plan })}
                />
                <Button size="sm" variant="light" onPress={onClose}>Cerrar</Button>
              </>
            )}
          />
        )}
        {view?.kind === "pipeline_chooser" && (
          <PipelineChooserForm
            planId={view.planId}
            onOpenHere={() => onSetView({
              kind: "pipeline_job_detail",
              planId: view.planId,
              pipeline: view.pipeline,
            })}
            onOpenTab={() => {
              const id = view.planId;
              onClose();
              onOpenPipelineTab?.(id);
            }}
            onCancel={onClose}
          />
        )}
        {view?.kind === "pipeline_job_detail" && (
          <PipelineJobEmbed
            pipeline={view.pipeline}
            onClose={onClose}
            onOpenPlan={(id) => onSetView({ kind: "detail", planId: id })}
            onFallbackNavigate={() => {
              const id = view.planId;
              onClose();
              onOpenPipelineTab?.(id);
            }}
          />
        )}
        {view?.kind === "create" && (
          <PlanCreateForm onClose={onClose} />
        )}
        {view?.kind === "create_feature_request" && (
          <FeatureRequestCreateForm
            onSuccess={(created) =>
              onSetView({ kind: "detail", planId: created.id })}
            onCancel={onClose}
          />
        )}
        {view?.kind === "report_bug" && (
          <PlanReportBugForm onClose={onClose} />
        )}
        {view?.kind === "update" && (
          <PlanUpdateForm
            plan={view.plan}
            onClose={closeToDetail(view.plan.id)}
          />
        )}
        {view?.kind === "assign" && (
          <PlanAssignForm
            plan={view.plan}
            onClose={closeToDetail(view.plan.id)}
          />
        )}
        {view?.kind === "claim_other" && (
          <PlanClaimOtherForm
            plan={view.plan}
            onSuccess={closeToDetail(view.plan.id)}
            onCancel={closeToDetail(view.plan.id)}
          />
        )}
        {view?.kind === "link_sprint" && (
          <PlanLinkSprintForm
            plan={view.plan}
            onSuccess={closeToDetail(view.plan.id)}
            onCancel={closeToDetail(view.plan.id)}
          />
        )}
        {view?.kind === "set_fixed" && (
          <PlanSetFixedForm
            plan={view.plan}
            onClose={closeToDetail(view.plan.id)}
          />
        )}
        {view?.kind === "reclassify" && (
          <PlanReclassifyForm
            plan={view.plan}
            onSuccess={closeToDetail(view.plan.id)}
            onCancel={closeToDetail(view.plan.id)}
          />
        )}
        {view?.kind === "requeue_autofix" && (
          <PlanRequeueAutofixForm
            plan={view.plan}
            onSuccess={(resp) => onSetView({
              kind: "requeue_autofix_success",
              plan: view.plan,
              resp,
            })}
            onCancel={closeToDetail(view.plan.id)}
          />
        )}
        {view?.kind === "requeue_autofix_success" && (
          <PlanRequeueAutofixSuccess
            plan={view.plan}
            resp={view.resp}
            onDone={closeToDetail(view.plan.id)}
          />
        )}
        {view?.kind === "close" && (
          <PlanCloseForm
            plan={view.plan}
            onClose={closeToDetail(view.plan.id)}
          />
        )}
        {view?.kind === "start_work" && (
          <PlanStartWorkForm
            plan={view.plan}
            onClose={closeToDetail(view.plan.id)}
          />
        )}
        {view?.kind === "set_priority" && (
          <PlanSetPriorityForm
            plan={view.plan}
            onClose={closeToDetail(view.plan.id)}
          />
        )}
        {view?.kind === "set_deadline" && (
          <PlanSetDeadlineForm
            plan={view.plan}
            onClose={closeToDetail(view.plan.id)}
          />
        )}
        {view?.kind === "cancel" && (
          <PlanUpdateForm
            plan={view.plan}
            presetStatus="cancelled"
            onClose={closeToDetail(view.plan.id)}
          />
        )}
        {view?.kind === "mark_duplicate" && (
          <PlanMarkDuplicateForm
            plan={view.plan}
            onClose={closeToDetail(view.plan.id)}
          />
        )}
        {view?.kind === "reopen_bug" && (
          <PlanReopenBugForm
            plan={view.plan}
            onClose={closeToDetail(view.plan.id)}
          />
        )}
        {view?.kind === "derivate_bug" && (
          <PlanDerivateBugForm
            plan={view.plan}
            onClose={closeToDetail(view.plan.id)}
          />
        )}
        {view?.kind === "bug_history" && (
          <PlanBugHistoryForm
            plan={view.plan}
            onClose={closeToDetail(view.plan.id)}
          />
        )}
        {view?.kind === "claim_for_autofix" && (
          <PlanClaimForAutofixForm
            plan={view.plan}
            onClose={closeToDetail(view.plan.id)}
          />
        )}
        {view?.kind === "mark_ready_review" && (
          <PlanMarkReadyReviewForm
            plan={view.plan}
            onClose={closeToDetail(view.plan.id)}
          />
        )}
        {view?.kind === "mark_need_human" && (
          <PlanMarkNeedHumanForm
            plan={view.plan}
            onClose={closeToDetail(view.plan.id)}
          />
        )}
        {view?.kind === "mark_answered" && (
          <PlanMarkAnsweredForm
            plan={view.plan}
            onClose={closeToDetail(view.plan.id)}
          />
        )}
      </ModalContent>
    </Modal>
  );
}
