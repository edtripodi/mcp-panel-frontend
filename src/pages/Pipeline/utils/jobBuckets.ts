import type {
  DesignJob, FeatureJob, TriageJob,
} from "../../../api/types";

/** Bucket UX para separar los jobs del pipeline por "qué necesita esto".
 *  Cinco categorías que agrupan los ~15 statuses server-side (que varían
 *  por etapa) en algo que el usuario entienda de un vistazo.
 *
 *  - `all`: sin filtro (default).
 *  - `in_progress`: el bot está trabajando. `queued`, `running`, `verifying`.
 *  - `awaiting_answers`: gate humano tipo pregunta — el user debe contestar.
 *    `design.awaiting_answers`, `feature.awaiting_answers`.
 *  - `needs_human`: gate humano tipo decisión / rescate — el user debe
 *    aprobar, reintentar o intervenir. `design.ready` (aprobar diseño),
 *    `feature.ready_review` (aprobar merge), `feature.need_human`,
 *    `feature.failed`, `design.failed`, `triage.failed`.
 *  - `finalized`: corrida terminada sin acción pendiente. `triage.done`,
 *    `feature.merged`. También cae acá cualquier status no reconocido con
 *    pinta terminal (ej. `cancelled` — no lo emite el BE hoy pero está
 *    previsto por permisividad del enum). */
export type JobBucket =
  | "all"
  | "in_progress"
  | "awaiting_answers"
  | "needs_human"
  | "finalized";

export const JOB_BUCKET_ORDER: readonly JobBucket[] = [
  "all", "in_progress", "awaiting_answers", "needs_human", "finalized",
];

/** Orden visual del filtro de bucket en las tabs "Pipeline" embebidas de
 *  Bugs/FRs/Directivas — prioriza lo accionable (Esperando respuesta →
 *  Necesita humano → En curso) por encima de lo terminado y del sin-filtro.
 *  Sandbox mantiene `JOB_BUCKET_ORDER` (arriba) para su BucketBar. */
export const PIPELINE_TAB_BUCKET_ORDER: readonly JobBucket[] = [
  "awaiting_answers", "needs_human", "in_progress", "finalized", "all",
];

export const JOB_BUCKET_LABELS: Record<JobBucket, string> = {
  all: "Todas",
  in_progress: "En curso",
  awaiting_answers: "Esperando respuesta",
  needs_human: "Necesita humano",
  finalized: "Terminadas",
};

/** Explicativos tipo tooltip. Ayuda al user a decidir qué filter usar sin
 *  tener que abrir cada corrida. */
export const JOB_BUCKET_TOOLTIPS: Record<JobBucket, string> = {
  all: "Sin filtro por status.",
  in_progress:
    "El bot está trabajando: queued / running / verifying. No requiere "
    + "acción humana todavía.",
  awaiting_answers:
    "Diseño o feature esperando que contestes preguntas del bot.",
  needs_human:
    "Requiere decisión o rescate humano: aprobar diseño, aprobar merge, "
    + "reintentar failed, o resolver need_human.",
  finalized:
    "Corridas terminadas sin acción pendiente: triage done, feature "
    + "merged, o cancelada.",
};

// ---- Clasificación por status --------------------------------------

const IN_PROGRESS_STATUSES = new Set([
  "queued", "running", "implementing", "verifying",
]);

const AWAITING_ANSWERS_STATUSES = new Set([
  "awaiting_answers",
]);

const NEEDS_HUMAN_STATUSES = new Set([
  "ready", "ready_review", "awaiting_merge", "need_human", "failed",
]);

const FINALIZED_STATUSES = new Set([
  "done", "merged", "cancelled",
]);

/** Clasifica un status crudo en su bucket UX. Los enums difieren por etapa
 *  (`TriageJobStatus`, `DesignJobStatus`, `FeatureJobStatus`) pero se
 *  comparten strings suficientemente entre sí. Status desconocidos caen a
 *  `finalized` como fallback conservador (mejor mostrarlos en "Terminadas"
 *  que ocultarlos por accidente en un bucket con acción pendiente). */
export function bucketForStatus(status: string | undefined | null): JobBucket {
  if (!status) return "finalized";
  if (IN_PROGRESS_STATUSES.has(status)) return "in_progress";
  if (AWAITING_ANSWERS_STATUSES.has(status)) return "awaiting_answers";
  if (NEEDS_HUMAN_STATUSES.has(status)) return "needs_human";
  if (FINALIZED_STATUSES.has(status)) return "finalized";
  return "finalized";
}

/** True si el job cae en el bucket seleccionado. `all` siempre pasa. */
export function matchesBucket(
  job: TriageJob | DesignJob | FeatureJob,
  bucket: JobBucket,
): boolean {
  if (bucket === "all") return true;
  return bucketForStatus(job.status) === bucket;
}
