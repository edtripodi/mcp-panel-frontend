import type { DesignJob, FeatureJob, TriageJob } from "../../../api/types";

/** Estado único del modal de /pipeline (CLAUDE.md regla 6). Los `*_detail`
 *  reciben el job lite de la card (trae `service_slug` para gatear las
 *  acciones) y refetchean el detalle completo por id. Las acciones reciben
 *  el job ya resuelto.
 *
 *  Nota: la vista de "contestar preguntas" se rediseñó a inline dentro del
 *  `*_detail` (warning card + botón "Enviar respuestas" en el footer). No
 *  hay más `design_answer` / `feature_answer` como acción separada. */
export type PipelineModalView =
  | null
  | { kind: "triage_detail"; job: TriageJob }
  | { kind: "design_detail"; job: DesignJob }
  | { kind: "feature_detail"; job: FeatureJob }
  | { kind: "design_approve"; job: DesignJob }
  | { kind: "feature_merge"; job: FeatureJob }
  | { kind: "feature_requeue"; job: FeatureJob };
