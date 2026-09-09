import type {
  PipelineRunDetailResponse,
  PipelineRunPhase,
  PipelineRunQuestion,
} from "../../../../../api/types";
import type {
  PipelineHumanWaitSegment,
  PipelineRunDetailModel,
  PipelineRunStageGroup,
  PipelineTimelineMode,
  PipelineWaterfallRow,
} from "../types/pipelineRunModel";


/** Umbral del gate del Modo B. Por debajo, el eje temporal tiene tan pocos
 *  anclajes reales que un Gantt sería una ilustración, no un dato. */
const TIMELINE_EXACT_RATIO_MIN = 0.3;

function num(v: number | null | undefined): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

/** Preserva la distinción `null` ≠ `0` (que en este contrato significa cosas
 *  distintas), pero descarta `NaN`/`Infinity`. */
function nullableNum(v: number | null | undefined): number | null {
  if (v == null) return null;
  return Number.isFinite(v) ? v : null;
}

/** `gap_before_s` con clamp defensivo.
 *
 *  El server ya convierte los gaps negativos en `null`, pero si alguna vez
 *  fallara, un negativo dibujaría una barra de ancho negativo — que en SVG no
 *  lanza: simplemente no se ve nada, y el hueco desaparece del waterfall sin
 *  ningún síntoma. Colapsar a `null` acá deja el caso en el único estado que
 *  la UI ya sabe representar ("hueco no medible"). */
function clampGap(v: number | null | undefined): number | null {
  const n = nullableNum(v);
  if (n == null) return null;
  return n < 0 ? null : n;
}

function toRow(p: PipelineRunPhase, idx: number): PipelineWaterfallRow {
  return {
    // El id del backend es único; el fallback lleva `idx` porque dos fases del
    // mismo (stage, round, phase) existen —es lo que produce un duplicado— y
    // sin el índice colisionarían como key de React.
    key: p?.id != null ? `ph-${p.id}` : `ph-${p?.phase ?? "?"}-${p?.round ?? "?"}-${idx}`,
    stage: p?.stage ?? null,
    phase: p?.phase ?? "—",
    round: nullableNum(p?.round),
    model: p?.model ?? null,
    costUsd: nullableNum(p?.cost_usd),
    numTurns: nullableNum(p?.num_turns),
    durationS: nullableNum(p?.duration_s),
    startedAt: p?.started_at ?? null,
    endedAt: p?.ended_at ?? null,
    gapBeforeS: clampGap(p?.gap_before_s),
    overlapsPrevious: p?.overlaps_previous === true,
    exactStart: p?.exact_start === true,
    isDuplicate: p?.duplicate_of != null,
    duplicateOf: nullableNum(p?.duplicate_of),
    hasTranscript: p?.has_transcript === true,
    worker: p?.worker ?? null,
    baseSha: p?.base_sha ?? null,
  };
}

/** Agrupa por el par `(stage, round)` y ordena por **ronda global**.
 *
 *  El Modo A posiciona por secuencia y no por coordenada temporal, porque el
 *  eje temporal no es confiable en el histórico — reordenar por `startedAt`
 *  reintroduciría la dependencia que el modo evita. Pero el orden de
 *  aparición de `phases[]` tampoco ES la secuencia: viene agrupado por job,
 *  así que las dos rondas del `design` salían pegadas y el waterfall se leía
 *  como un agrupamiento por tipo de etapa.
 *
 *  El `round` es un contador **global** del ticket: la ronda 0 corre todas
 *  sus etapas, después la 1, después la 2. Por eso se ordena por él, y el
 *  orden de aparición queda sólo como desempate DENTRO de una ronda (el
 *  `sort` es estable en todos los motores modernos).
 *
 *  ⚠ Esto invierte la decisión del plan 1957, que asumía `round` como
 *  contador por etapa (`design` corriendo sus rondas 0 y 1 antes de que el
 *  executor arrancara la suya). La premisa era falsa; ver `_VIEW.md`. */
function groupRows(rows: PipelineWaterfallRow[]): PipelineRunStageGroup[] {
  const groups = new Map<string, PipelineRunStageGroup>();
  for (const row of rows) {
    const key = `${row.stage ?? "∅"}::${row.round ?? "∅"}`;
    let g = groups.get(key);
    if (!g) {
      g = {
        key,
        stage: row.stage,
        round: row.round,
        rows: [],
        costUsd: 0,
        durationS: 0,
        rowCount: 0,
        duplicateCount: 0,
        models: [],
      };
      groups.set(key, g);
    }
    g.rows.push(row);
    g.rowCount += 1;
    if (row.isDuplicate) {
      g.duplicateCount += 1;
    } else {
      // ⚠ Trampa 3: `phases[]` incluye duplicados pero `run`/`by_*` no. Sumar
      // sin filtrar da más que `run.cost_usd` y el desglose no cierra con el
      // encabezado — sin ningún error visible.
      g.costUsd += num(row.costUsd);
      g.durationS += num(row.durationS);
    }
    if (row.model && !g.models.includes(row.model)) g.models.push(row.model);
  }

  // Orden: ronda global asc, y dentro de cada ronda el orden de aparición.
  //
  // El bucket "sin etapa" va al final y NO participa del orden por ronda: no
  // tiene lugar propio en el flujo, así que meterlo en medio de una ronda
  // sería peor que dejarlo aparte.
  //
  // Las filas sin `round` van primero: es lo que corre antes de que arranque
  // la ronda 0 (feasibility, triage), igual que el bucket "Preparación" del
  // `FixJobPipeline`.
  const stagelessRank = (g: PipelineRunStageGroup) => (g.stage == null ? 1 : 0);
  const roundRank = (g: PipelineRunStageGroup) => (g.round == null ? -1 : g.round);
  return [...groups.values()].sort((a, b) => {
    const sa = stagelessRank(a);
    const sb = stagelessRank(b);
    if (sa !== sb) return sa - sb;
    // Dentro del bucket sin etapa no hay secuencia que respetar: orden de
    // aparición (0 = empate, y el sort estable lo conserva).
    if (sa === 1) return 0;
    return roundRank(a) - roundRank(b);
  });
}

function toWaitSegment(
  q: PipelineRunQuestion,
  idx: number,
): PipelineHumanWaitSegment | null {
  if (!q?.asked_at) return null;
  const answeredAt = q.answered_at ?? null;
  // `wait_s` del backend es la fuente; si faltara pero hay ambos timestamps,
  // se deriva. Una pregunta abierta queda en `null` a propósito.
  let durationS = nullableNum(q.wait_s);
  if (durationS == null && answeredAt) {
    const a = Date.parse(q.asked_at);
    const b = Date.parse(answeredAt);
    if (Number.isFinite(a) && Number.isFinite(b) && b >= a) {
      durationS = (b - a) / 1000;
    }
  }
  return {
    key: q.id != null ? `q-${q.id}` : `q-${idx}`,
    askedAt: q.asked_at,
    answeredAt,
    durationS: answeredAt ? durationS : null,
    answeredBy: q.answered_by ?? null,
    kind: q.kind ?? "—",
    status: q.status ?? "—",
    jobKind: q.job_kind ?? "—",
    round: nullableNum(q.round),
  };
}

function resolveTimelineMode(ratio: number): PipelineTimelineMode {
  if (ratio >= 1) return "exact";
  if (ratio <= 0) return "derived";
  return "mixed";
}

/** Deriva el modelo del drawer de detalle desde `/pipeline/runs/{plan_id}`.
 *
 *  Función **pura**. Concentra las tres trampas del contrato que, si se
 *  resuelven en los componentes, se resuelven mal en cada uno:
 *
 *  1. **Duplicados**: se muestran como filas pero se excluyen de toda suma.
 *  2. **Gaps negativos**: clamp a `null`, el estado que la UI sabe dibujar.
 *  3. **Preguntas abiertas**: `durationS: null` y fuera del total. */
export function buildPipelineRunDetailModel(
  response: PipelineRunDetailResponse,
): PipelineRunDetailModel {
  const phases = response?.phases ?? [];
  const rows = phases.map(toRow);

  const quality = response?.timeline_quality;
  const ratio = num(quality?.exact_ratio);
  const totalPhases = num(quality?.phases) || rows.length;
  const derived = num(quality?.derived_starts);

  const segments = (response?.questions ?? [])
    .map(toWaitSegment)
    .filter((s): s is PipelineHumanWaitSegment => s != null);

  return {
    planId: response?.run?.plan_id ?? 0,
    run: response?.run,
    rows,
    stageGroups: groupRows(rows),
    timelineMode: resolveTimelineMode(ratio),
    timelineNote: quality?.note ?? null,
    derivedPct: totalPhases > 0 ? (derived / totalPhases) * 100 : 0,
    // Se **oculta** el modo, no se deshabilita: un botón muerto invita a
    // clickearlo y no explica nada. Mismo patrón que `showPorDev` de
    // `ActivityHeatmapTabs`.
    canShowTimeline: ratio > TIMELINE_EXACT_RATIO_MIN,
    humanWaitSegments: segments,
    totalHumanWaitS: segments.reduce((acc, s) => acc + num(s.durationS), 0),
    openQuestionCount: segments.filter((s) => s.answeredAt == null).length,
    jobs: response?.jobs ?? [],
    events: response?.events ?? [],
    duplicateCount: num(response?.duplicates?.count),
    duplicateCostUsd: num(response?.duplicates?.cost_usd),
    isRunning: response?.run?.finished_at == null,
  };
}
