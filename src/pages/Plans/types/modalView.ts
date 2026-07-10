import type { PlanFull, PostRequeueAutofixResponse } from "../../../api/types";
import type { TabKey as PlanDetailTab } from "../components/PlanDetail";

// Discriminated union de los modales que abre PlansPage. Un único `<Modal>`
// renderiza el contenido correspondiente (CLAUDE.md regla 6).

export type PlansModalView =
  | { kind: "detail"; planId: number; initialTab?: PlanDetailTab }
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
  | null;
