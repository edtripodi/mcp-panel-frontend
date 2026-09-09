import type {
  PipelineCostBucket,
  PipelineRunOrderBy,
} from "../../../../../api/types";

/** Filtros de dominio de la vista de costos. Objeto único (regla del proyecto:
 *  un `useState` por grupo de filtros, no uno por campo).
 *
 *  **Los umbrales numéricos se guardan como `string`, no `number`**: hacen
 *  roundtrip por la URL y un `""` intermedio mientras el user tipea no es un
 *  número. El cast con guard `Number.isFinite` vive en un solo lugar
 *  (`numParam` de `serializePipelineRunFilters`), así que un valor a medio
 *  escribir se omite del request en vez de viajar como `NaN`.
 *
 *  Las fechas son ISO-8601. Los rangos son **half-open**: `_since` es `>=`,
 *  `_until` es `<`. */
export interface PipelineRunFilters {
  // ---- Propios del pipeline ----
  kind: string[];
  outcome: string[];
  serviceSlug: string;
  startedSince: string;
  startedUntil: string;
  finishedSince: string;
  finishedUntil: string;
  costUsdGte: string;
  costUsdLte: string;
  turnsGte: string;
  wallTimeSGte: string;
  wallTimeSLte: string;
  agentTimeSGte: string;
  idleTimeSGte: string;
  roundsGte: string;
  execCountGte: string;
  hasQuestions: boolean;
  hasTelemetry: boolean;
  /** `generations > rounds + 1` → el pipeline tiró trabajo (#2381). */
  workDiscarded: boolean;
  /** `> 1` worker sobre el mismo ticket → concurrencia (#2381). */
  multiWorker: boolean;
  /** ⚠ **Única excepción** a "los booleanos sólo se mandan si son `true`".
   *  El default server-side ya es `true`, así que el valor no-default es
   *  `false` y es ése el que hay que mandar. Ver `serializePipelineRunFilters`. */
  dedupe: boolean;

  // ---- Heredados de la matriz de Plan ----
  /** ⚠ **Un solo valor, no CSV** (verificado contra el backend, #2406 fase 3).
   *  A diferencia de `kind` y `outcome`, estos dos heredan el parser de
   *  `plan_filter_sql`, que espera un escalar: mandarle `"done,open"` no da
   *  400 — lo **ignora en silencio y devuelve todo**. Un multi-select acá
   *  mostraría "filtrado por 2 estados" sobre el listado completo, que es peor
   *  que un error visible. Repetir el param tampoco sirve: gana el último.
   *
   *  ⚠ Además, la whitelist del builder **no incluye** `need_human` ni
   *  `ready_review`: para esos dos hay que filtrar por `outcome`. */
  planStatus: string;
  planPriority: string;
  scopeType: string;
  scopeId: string;
  authorEmail: string;
  assigneeEmail: string;
  sprintId: string;
  mineOnly: boolean;
  awaitingHuman: boolean;
}

/** Estado neutro. `dedupe: true` replica el default del backend — con eso el
 *  filtro no viaja y el querystring queda limpio. */
export const EMPTY_PIPELINE_RUN_FILTERS: PipelineRunFilters = {
  kind: [],
  outcome: [],
  serviceSlug: "",
  startedSince: "",
  startedUntil: "",
  finishedSince: "",
  finishedUntil: "",
  costUsdGte: "",
  costUsdLte: "",
  turnsGte: "",
  wallTimeSGte: "",
  wallTimeSLte: "",
  agentTimeSGte: "",
  idleTimeSGte: "",
  roundsGte: "",
  execCountGte: "",
  hasQuestions: false,
  hasTelemetry: false,
  workDiscarded: false,
  multiWorker: false,
  dedupe: true,
  planStatus: "",
  planPriority: "",
  scopeType: "",
  scopeId: "",
  authorEmail: "",
  assigneeEmail: "",
  sprintId: "",
  mineOnly: false,
  awaitingHuman: false,
};

/** Orden default. Es `-last_activity_at` y **no** `-finished_at` a propósito:
 *  `finished_at` es `null` mientras algún job siga vivo, así que ordenar por
 *  él manda los runs activos al fondo — justo los que hay que mirar.
 *  `last_activity_at` siempre viene poblado. */
export const DEFAULT_PIPELINE_RUN_ORDER_BY: PipelineRunOrderBy =
  "-last_activity_at";

export const DEFAULT_PIPELINE_COST_BUCKET: PipelineCostBucket = "day";

/** Modo de visualización de la vista. Es **view-mode, no filtro**: vive fuera
 *  de `serializeFilters` y sobrevive a "Limpiar filtros", igual que el
 *  `?group=` de `PlansTable`. */
export type PipelineCostViewMode = "dashboard" | "table";

export const DEFAULT_PIPELINE_COST_VIEW: PipelineCostViewMode = "dashboard";

/** `true` si algún filtro de dominio está activo. Lo usa el empty-state para
 *  distinguir "no hay resultados con estos filtros" de "no hay nada".
 *
 *  ⚠ `dedupe` cuenta como activo sólo cuando está en `false` — su neutro es
 *  `true`. */
export function hasActivePipelineRunFilters(f: PipelineRunFilters): boolean {
  return (
    f.kind.length > 0 ||
    f.outcome.length > 0 ||
    f.hasQuestions ||
    f.hasTelemetry ||
    f.workDiscarded ||
    f.multiWorker ||
    f.mineOnly ||
    f.awaitingHuman ||
    !f.dedupe ||
    [
      f.serviceSlug, f.startedSince, f.startedUntil, f.finishedSince,
      f.finishedUntil, f.costUsdGte, f.costUsdLte, f.turnsGte,
      f.wallTimeSGte, f.wallTimeSLte, f.agentTimeSGte, f.idleTimeSGte,
      f.roundsGte, f.execCountGte, f.scopeType, f.scopeId, f.authorEmail,
      f.assigneeEmail, f.sprintId, f.planStatus, f.planPriority,
    ].some((v) => v.trim() !== "")
  );
}
