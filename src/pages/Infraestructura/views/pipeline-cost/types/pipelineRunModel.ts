import type {
  PipelineCostBucket,
  PipelineCostPeriodPoint,
  PipelineRunEvent,
  PipelineRunJobRef,
  PipelineRunListItem,
  PipelineRunsTotals,
} from "../../../../../api/types";

// ═══ Detalle de UN ticket ═══════════════════════════════════════════

/** Confiabilidad del eje temporal, derivada de `timeline_quality.exact_ratio`.
 *
 *  - `exact`   — todas las fases tienen `started_at` real (`ratio >= 1`).
 *  - `derived` — ninguna (`ratio <= 0`). Es el valor de **todo el histórico**
 *    anterior a la migración 0075.
 *  - `mixed`   — intermedio. */
export type PipelineTimelineMode = "exact" | "derived" | "mixed";

/** Una fila del waterfall. */
export interface PipelineWaterfallRow {
  /** Id propio de la fase, o una clave sintética si el backend no lo trajo.
   *  Nunca `${stage}-${round}-${phase}` a secas: dos fases del mismo trío
   *  existen (es justamente lo que produce un duplicado) y colisionarían como
   *  key de React, haciendo desaparecer una fila. */
  key: string;
  stage: string | null;
  phase: string;
  round: number | null;
  model: string | null;
  costUsd: number | null;
  /** ⚠ Del campo `num_turns` del contrato, NO `turns`. */
  numTurns: number | null;
  durationS: number | null;
  startedAt: string | null;
  /** ⚠ Del campo `ended_at` del contrato, NO `finished_at`. */
  endedAt: string | null;
  /** Nunca negativo: el server ya los clampea a `null`, y acá se vuelve a
   *  defender por si el FE recibiera uno. */
  gapBeforeS: number | null;
  /** `true` ⇒ corrió en paralelo con la anterior. **No sumar los tiempos.** */
  overlapsPrevious: boolean;
  /** `false` ⇒ el inicio se derivó de `created_at - duration_s`. */
  exactStart: boolean;
  /** `true` ⇒ fila del doble-registro (#2367). **Excluida de las sumas**,
   *  pero visible: así se ve *por qué* hay más filas que costo. */
  isDuplicate: boolean;
  /** Id de la fase que sobrevivió al dedupe, para el badge. */
  duplicateOf: number | null;
  hasTranscript: boolean;
  worker: string | null;
  baseSha: string | null;
}

/** Grupo del Modo A: un `(stage, round)`.
 *
 *  Se agrupa por el **par**, no sólo por stage: un ticket real da ~15 grupos
 *  (`execute 0`, `validate 0`, `execute 1`, …), que es una lista navegable.
 *  Agrupar sólo por stage daría 4 grupos de 26 filas — el problema que el
 *  colapso venía a resolver. */
export interface PipelineRunStageGroup {
  key: string;
  /** `null` → bucket "sin etapa", ordenado al final. */
  stage: string | null;
  round: number | null;
  rows: PipelineWaterfallRow[];
  /** Suma de las filas **no duplicadas** únicamente. */
  costUsd: number;
  durationS: number;
  /** Incluye las duplicadas: es el conteo de filas que se van a dibujar. */
  rowCount: number;
  duplicateCount: number;
  models: string[];
}

/** Un tramo de espera humana, derivado de `questions[]`. Es la porción del
 *  `idle_time_s` que se explica por un handoff, distinta de la espera en cola
 *  (`jobs[].queue_wait_s`). */
export interface PipelineHumanWaitSegment {
  key: string;
  askedAt: string;
  /** `null` = la pregunta sigue abierta. */
  answeredAt: string | null;
  /** `null` mientras siga abierta — y en ese caso **no** suma al total: un
   *  contador que crece solo mentiría sobre una espera que todavía no terminó. */
  durationS: number | null;
  /** ⚠ Del campo `answered_by`, NO `answered_by_email`. */
  answeredBy: string | null;
  kind: string;
  status: string;
  jobKind: string;
  round: number | null;
}

export interface PipelineRunDetailModel {
  planId: number;
  run: PipelineRunListItem;
  /** Todas las filas, duplicadas incluidas, en orden de secuencia. */
  rows: PipelineWaterfallRow[];
  stageGroups: PipelineRunStageGroup[];
  timelineMode: PipelineTimelineMode;
  timelineNote: string | null;
  /** 0-100. Alimenta el copy del banner de calidad. */
  derivedPct: number;
  /** `true` cuando el eje temporal real es dibujable. El gate del Modo B. */
  canShowTimeline: boolean;
  humanWaitSegments: PipelineHumanWaitSegment[];
  /** Suma de los tramos **cerrados** únicamente. */
  totalHumanWaitS: number;
  openQuestionCount: number;
  /** Passthrough: no hay derivación que justifique transformarlos, pero pasan
   *  por el modelo igual para que el drawer no toque la respuesta cruda. */
  jobs: PipelineRunJobRef[];
  events: PipelineRunEvent[];
  duplicateCount: number;
  /** Passthrough de `duplicates.cost_usd`, **no recalculado** desde las filas:
   *  la cifra oficial es la del backend. */
  duplicateCostUsd: number;
  isRunning: boolean;
}

/** Modelos derivados, FE-only.
 *
 *  ⚠ Dirección de la dependencia: **contrato ← derivado, nunca al revés**.
 *  Este archivo importa de `api/types.ts`; `api/types.ts` no lo importa jamás.
 *  Si un tipo de acá empieza a hacer falta en la capa de API, es señal de que
 *  el backend debería devolverlo, no de invertir el import. */

/** Una porción de cualquier desglose (`by_service`, `by_stage`, `by_model`).
 *
 *  **Existe porque el backend devuelve DOS formas distintas** para lo que
 *  conceptualmente es lo mismo (verificado contra el backend, #2406 fase 1):
 *
 *  | Origen | Conteo | Turnos | Tiempo |
 *  |---|---|---|---|
 *  | `by_service` | `runs` | `turns` | `agent_time_s` |
 *  | `by_stage` / `by_phase` / `by_model` | `count` | `num_turns` | `duration_s` |
 *
 *  Salen de queries distintas sobre tablas distintas. Normalizarlas acá es lo
 *  que permite que un solo componente de chart sirva para las tres dimensiones
 *  sin que cada uno tenga que saber de qué endpoint vino su dato. */
export interface PipelineCostSlice {
  /** Clave cruda del backend (`"integraciones"`, `"execute"`, `"opus"`). */
  key: string;
  /** Etiqueta para mostrar. Cae a `key` si no hay traducción. */
  label: string;
  costUsd: number;
  /** `runs` o `count` según la dimensión — ya unificado. */
  count: number;
  turns: number;
  /** `agent_time_s` o `duration_s` según la dimensión. */
  durationS: number;
  /** Sólo `by_service` lo trae; `0` en las demás dimensiones. */
  idleS: number;
  /** Costo medio por unidad. **La métrica de eficiencia**: una etapa puede
   *  tener un total bajo y un promedio alto. `0` si `count` es 0 — nunca
   *  `NaN` ni `Infinity`. */
  avgCostPerUnit: number;
  /** Participación en el costo de SU dimensión, 0-100. `0` si la dimensión
   *  entera suma 0 (evita `0/0`). */
  pct: number;
}

/** Composición del tiempo del período. El ancho total es `wallS`.
 *
 *  ⚠ `idle` NO es una alarma: es cola + espera humana + recreate del sandbox.
 *  No genera costo. Por eso va en `default-300` neutro y no en `warning`. */
export interface PipelineTimeComposition {
  agentS: number;
  idleS: number;
  wallS: number;
  agentPct: number;
  idlePct: number;
}

/** Costo fantasma del doble-registro (#2367), ya normalizado.
 *
 *  ⚠ El summary lo devuelve con la clave `rows` y el detalle con `count`.
 *  Acá es siempre `rows`. */
export interface PipelineDuplicatesModel {
  rows: number;
  costUsd: number;
  /** Cuánto representa sobre el costo total mostrado, 0-100. */
  pctOfTotal: number;
}

export interface PipelineCostSummaryModel {
  /** Passthrough. ⚠ Es el agregado del conjunto filtrado **completo**, no de
   *  ninguna página, y está recortado por la ACL del caller. La UI lo aclara;
   *  el modelo no lo puede resolver. */
  totals: PipelineRunsTotals;
  byService: PipelineCostSlice[];
  byStage: PipelineCostSlice[];
  byModel: PipelineCostSlice[];
  /** Serie temporal, orden cronológico ascendente.
   *
   *  ⚠ Agrupa por cuándo **arrancó** el ticket, no por cuándo se gastó, y en
   *  TZ Argentina. La UI lleva una footnote siempre visible. */
  byPeriod: PipelineCostPeriodPoint[];
  bucket: PipelineCostBucket;
  /** `false` = el user pidió el costo crudo, con el doble-registro adentro. */
  dedupe: boolean;
  timeComposition: PipelineTimeComposition;
  topRuns: PipelineRunListItem[];
  duplicates: PipelineDuplicatesModel;
  /** `true` cuando no hay ni una corrida en el conjunto filtrado. Lo usa el
   *  empty-state para no dibujar seis charts vacíos. */
  isEmpty: boolean;
}
