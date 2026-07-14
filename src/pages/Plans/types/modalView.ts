import type {
  PlanFull, PlanPipelineState, PostRequeueAutofixResponse,
} from "../../../api/types";
import type { TabKey as PlanDetailTab } from "../components/PlanDetail";

// Discriminated union de los modales que abre PlansPage. Un único `<Modal>`
// renderiza el contenido correspondiente (CLAUDE.md regla 6).

export type PlansModalView =
  | { kind: "detail"; planId: number; initialTab?: PlanDetailTab }
  // Chip Pipeline del listado: chooser que ofrece embeber el job del pipeline
  // o navegar a la tab Pipeline top-level (comportamiento clásico). El
  // consumer decide cómo se hace el navigate. `pipeline` viaja para poder
  // resolver stage + job_id sin re-fetchear el plan al elegir "Abrir aquí".
  | { kind: "pipeline_chooser"; planId: number; pipeline: PlanPipelineState }
  // Job del pipeline (triage/design/feature) embebido: se llega vía
  // "Abrir aquí" desde el chooser. Reusa el case-switch de /pipeline.
  | { kind: "pipeline_job_detail"; planId: number; pipeline: PlanPipelineState }
  | { kind: "create" }
  | { kind: "create_feature_request" }
  | { kind: "report_bug" }
  | { kind: "update"; plan: PlanFull }
  | { kind: "assign"; plan: PlanFull }
  | { kind: "claim_other"; plan: PlanFull }
  | { kind: "link_sprint"; plan: PlanFull }
  | { kind: "set_fixed"; plan: PlanFull }
  | { kind: "reclassify"; plan: PlanFull }
  | { kind: "requeue_autofix"; plan: PlanFull }
  | { kind: "requeue_autofix_success"; plan: PlanFull; resp: PostRequeueAutofixResponse }
  // Fase 1 — lifecycle universal (CLI-generator para pegar en Claude Code).
  | { kind: "close"; plan: PlanFull }
  | { kind: "start_work"; plan: PlanFull }
  | { kind: "set_priority"; plan: PlanFull }
  | { kind: "set_deadline"; plan: PlanFull }
  // "cancel" reusa PlanUpdateForm con status preseteado en cancelled.
  | { kind: "cancel"; plan: PlanFull }
  // Fase 2 — específicos de bug (CLI-generator).
  | { kind: "mark_duplicate"; plan: PlanFull }
  | { kind: "reopen_bug"; plan: PlanFull }
  | { kind: "derivate_bug"; plan: PlanFull }
  | { kind: "bug_history"; plan: PlanFull }
  // Fase 4 — overrides manuales del pipeline del auto-fixer bot (staff-only).
  | { kind: "claim_for_autofix"; plan: PlanFull }
  | { kind: "mark_ready_review"; plan: PlanFull }
  | { kind: "mark_need_human"; plan: PlanFull }
  | { kind: "mark_answered"; plan: PlanFull }
  | null;
