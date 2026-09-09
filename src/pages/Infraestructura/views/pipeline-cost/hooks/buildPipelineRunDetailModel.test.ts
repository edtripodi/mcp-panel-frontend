import assert from "node:assert/strict";
import type {
  PipelineRunDetailResponse,
  PipelineRunListItem,
  PipelineRunPhase,
  PipelineRunQuestion,
} from "../../../../../api/types";
import { buildPipelineRunDetailModel } from "./buildPipelineRunDetailModel";

type Case = { name: string; run: () => void };
const cases: Case[] = [];
const test = (name: string, run: () => void) => cases.push({ name, run });

const run = (patch: Partial<PipelineRunListItem> = {}) =>
  ({ plan_id: 2315, finished_at: "2026-07-29T02:46:17Z", ...patch }) as PipelineRunListItem;

const phase = (patch: Partial<PipelineRunPhase> = {}): PipelineRunPhase =>
  ({
    id: 1,
    phase: "feat_executor",
    stage: "execute",
    round: 0,
    model: "sonnet",
    outcome: "ok",
    started_at: "2026-07-28T12:00:00Z",
    ended_at: "2026-07-28T12:10:00Z",
    exact_start: true,
    duration_s: 600,
    gap_before_s: 10,
    overlaps_previous: false,
    num_turns: 40,
    cost_usd: 10,
    input_tokens: 0,
    output_tokens: 0,
    cache_read_tokens: 0,
    cache_creation_tokens: 0,
    has_transcript: false,
    worker: null,
    base_sha: null,
    job: { fix: null, feature: null, triage: null, design: null },
    duplicate_of: null,
    ...patch,
  }) as PipelineRunPhase;

const question = (patch: Partial<PipelineRunQuestion> = {}): PipelineRunQuestion =>
  ({
    id: 41,
    job_kind: "design",
    job_id: 94,
    round: 1,
    kind: "decision",
    status: "answered",
    synthetic: false,
    asked_at: "2026-07-28T10:00:00Z",
    answered_at: "2026-07-28T11:00:00Z",
    answered_by: "lautaro@rtogp.com",
    wait_s: 3600,
    ...patch,
  }) as PipelineRunQuestion;

const resp = (
  patch: Partial<PipelineRunDetailResponse> = {},
): PipelineRunDetailResponse =>
  ({
    run: run(),
    phases: [],
    by_phase: {},
    by_stage: {},
    by_model: {},
    by_round: [],
    questions: [],
    jobs: [],
    events: [],
    duplicates: { count: 0, cost_usd: 0 },
    timeline_quality: {
      phases: 0, exact_starts: 0, derived_starts: 0, overlaps: 0,
      exact_ratio: 1, note: null,
    },
    ...patch,
  }) as PipelineRunDetailResponse;

// ─── Duplicados (trampa 3) ───

test("duplicados: se MUESTRAN como filas pero se EXCLUYEN de la suma", () => {
  const m = buildPipelineRunDetailModel(
    resp({
      phases: [
        phase({ id: 1, cost_usd: 10, duration_s: 100 }),
        phase({ id: 2, cost_usd: 3, duration_s: 30, duplicate_of: 1 }),
      ],
    }),
  );
  const g = m.stageGroups[0];
  assert.equal(g.rowCount, 2, "las 2 filas se dibujan");
  assert.equal(g.rows.length, 2);
  assert.equal(g.duplicateCount, 1);
  assert.equal(g.costUsd, 10, "sólo suma la no-duplicada");
  assert.equal(g.durationS, 100);
});

test("duplicados: la fila duplicada queda marcada con su origen", () => {
  const m = buildPipelineRunDetailModel(
    resp({ phases: [phase({ id: 1 }), phase({ id: 2, duplicate_of: 1 })] }),
  );
  const dup = m.rows.find((r) => r.isDuplicate);
  assert.ok(dup);
  assert.equal(dup.duplicateOf, 1);
  assert.equal(m.rows.filter((r) => !r.isDuplicate).length, 1);
});

test("duplicados: count y costo son passthrough del backend, no recalculados", () => {
  // La cifra oficial es la del server. Recalcularla desde las filas daría otro
  // número si el dedupe del backend usa un criterio distinto al `duplicate_of`.
  const m = buildPipelineRunDetailModel(
    resp({
      phases: [phase({ id: 1, cost_usd: 999 })],
      duplicates: { count: 26, cost_usd: 72.1935 },
    }),
  );
  assert.equal(m.duplicateCount, 26);
  assert.equal(m.duplicateCostUsd, 72.1935);
});

test("duplicados: la suma de grupos cierra con run.cost_usd (caso real)", () => {
  // Reproduce la relación medida en el plan 1957: 91 fases, 8 duplicadas,
  // suma total 303.2883, suma no-dup 287.8134 = run.cost_usd.
  const phases = [
    phase({ id: 1, cost_usd: 287.8134, duration_s: 10 }),
    phase({ id: 2, cost_usd: 15.4749, duration_s: 5, duplicate_of: 1 }),
  ];
  const m = buildPipelineRunDetailModel(
    resp({ phases, duplicates: { count: 1, cost_usd: 15.4749 } }),
  );
  const sum = m.stageGroups.reduce((a, g) => a + g.costUsd, 0);
  assert.equal(Number(sum.toFixed(4)), 287.8134);
});

// ─── `timelineMode` en los 3 valores ───

test("timelineMode: exact cuando ratio >= 1", () => {
  const m = buildPipelineRunDetailModel(
    resp({ timeline_quality: { phases: 2, exact_starts: 2, derived_starts: 0, overlaps: 0, exact_ratio: 1, note: null } }),
  );
  assert.equal(m.timelineMode, "exact");
  assert.equal(m.canShowTimeline, true);
});

test("timelineMode: derived cuando ratio <= 0 (todo el histórico)", () => {
  const m = buildPipelineRunDetailModel(
    resp({ timeline_quality: { phases: 124, exact_starts: 0, derived_starts: 124, overlaps: 84, exact_ratio: 0, note: "…" } }),
  );
  assert.equal(m.timelineMode, "derived");
  assert.equal(m.canShowTimeline, false, "el Modo B se OCULTA, no se deshabilita");
  assert.equal(m.derivedPct, 100);
});

test("timelineMode: mixed en el medio", () => {
  const m = buildPipelineRunDetailModel(
    resp({ timeline_quality: { phases: 10, exact_starts: 5, derived_starts: 5, overlaps: 0, exact_ratio: 0.5, note: null } }),
  );
  assert.equal(m.timelineMode, "mixed");
  assert.equal(m.canShowTimeline, true, "0.5 > 0.3 → el eje real es dibujable");
  assert.equal(m.derivedPct, 50);
});

test("timelineMode: el gate del Modo B está en 0.3", () => {
  const at = (r: number) =>
    buildPipelineRunDetailModel(
      resp({ timeline_quality: { phases: 10, exact_starts: 0, derived_starts: 0, overlaps: 0, exact_ratio: r, note: null } }),
    ).canShowTimeline;
  assert.equal(at(0.3), false, "el umbral es estricto");
  assert.equal(at(0.31), true);
  assert.equal(at(0.29), false);
});

// ─── `gap_before_s` ───

test("gap: un negativo hostil colapsa a null, no dibuja ancho negativo", () => {
  const m = buildPipelineRunDetailModel(
    resp({ phases: [phase({ gap_before_s: -500 })] }),
  );
  assert.equal(m.rows[0].gapBeforeS, null);
});

test("gap: null + overlaps_previous NO es dato faltante, se preserva", () => {
  const m = buildPipelineRunDetailModel(
    resp({ phases: [phase({ gap_before_s: null, overlaps_previous: true })] }),
  );
  assert.equal(m.rows[0].gapBeforeS, null);
  assert.equal(m.rows[0].overlapsPrevious, true);
});

test("gap: 0 es un gap medido, no se colapsa a null", () => {
  const m = buildPipelineRunDetailModel(
    resp({ phases: [phase({ gap_before_s: 0 })] }),
  );
  assert.equal(m.rows[0].gapBeforeS, 0);
});

// ─── Nombres de campo traicioneros ───

test("campos: lee ended_at y num_turns, NO finished_at ni turns", () => {
  const m = buildPipelineRunDetailModel(
    resp({
      phases: [phase({ ended_at: "2026-07-28T13:04:36Z", num_turns: 40 })],
    }),
  );
  assert.equal(m.rows[0].endedAt, "2026-07-28T13:04:36Z");
  assert.equal(m.rows[0].numTurns, 40);
});

test("campos: la pregunta lee answered_by, NO answered_by_email", () => {
  const m = buildPipelineRunDetailModel(
    resp({ questions: [question({ answered_by: "lautaro@rtogp.com" })] }),
  );
  assert.equal(m.humanWaitSegments[0].answeredBy, "lautaro@rtogp.com");
});

// ─── Preguntas ───

test("preguntas: vacías no explotan", () => {
  const m = buildPipelineRunDetailModel(resp({ questions: [] }));
  assert.deepEqual(m.humanWaitSegments, []);
  assert.equal(m.totalHumanWaitS, 0);
  assert.equal(m.openQuestionCount, 0);
});

test("preguntas: una abierta da durationS null y NO suma al total", () => {
  const m = buildPipelineRunDetailModel(
    resp({
      questions: [
        question({ id: 1, wait_s: 3600, answered_at: "2026-07-28T11:00:00Z" }),
        question({ id: 2, wait_s: 99999, answered_at: null, answered_by: null, status: "open" }),
      ],
    }),
  );
  const open = m.humanWaitSegments.find((s) => s.answeredAt == null);
  assert.ok(open);
  assert.equal(open.durationS, null, "una espera en curso no tiene duración final");
  assert.equal(m.totalHumanWaitS, 3600, "sólo suma la cerrada");
  assert.equal(m.openQuestionCount, 1);
});

test("preguntas: sin wait_s pero con ambos timestamps, se deriva", () => {
  const m = buildPipelineRunDetailModel(
    resp({
      questions: [
        question({
          wait_s: null,
          asked_at: "2026-07-28T10:00:00Z",
          answered_at: "2026-07-28T10:30:00Z",
        }),
      ],
    }),
  );
  assert.equal(m.humanWaitSegments[0].durationS, 1800);
});

test("preguntas: una sin asked_at se descarta en vez de romper el eje", () => {
  const m = buildPipelineRunDetailModel(
    resp({ questions: [question({ asked_at: null as never })] }),
  );
  assert.deepEqual(m.humanWaitSegments, []);
});

// ─── Agrupamiento ───

test("phases vacío no explota", () => {
  const m = buildPipelineRunDetailModel(resp({ phases: [] }));
  assert.deepEqual(m.rows, []);
  assert.deepEqual(m.stageGroups, []);
});

test("dos fases con el MISMO stage/round/phase dan keys distintas", () => {
  // Es exactamente el caso del doble-registro. Con keys iguales, React
  // colapsaría las filas y una desaparecería de la vista sin error.
  const m = buildPipelineRunDetailModel(
    resp({
      phases: [
        phase({ id: null as never, phase: "v1", stage: "validate", round: 0 }),
        phase({ id: null as never, phase: "v1", stage: "validate", round: 0 }),
      ],
    }),
  );
  assert.equal(m.rows.length, 2);
  assert.notEqual(m.rows[0].key, m.rows[1].key);
});

test("agrupa por el par (stage, round), no sólo por stage", () => {
  const m = buildPipelineRunDetailModel(
    resp({
      phases: [
        phase({ id: 1, stage: "execute", round: 0 }),
        phase({ id: 2, stage: "validate", round: 0 }),
        phase({ id: 3, stage: "execute", round: 1 }),
        phase({ id: 4, stage: "validate", round: 1 }),
      ],
    }),
  );
  assert.equal(m.stageGroups.length, 4);
  assert.deepEqual(
    m.stageGroups.map((g) => `${g.stage}:${g.round}`),
    ["execute:0", "validate:0", "execute:1", "validate:1"],
  );
});

test("los grupos se ordenan por ronda GLOBAL, no por orden de aparición", () => {
  // El `round` es un contador global del ticket: la ronda 0 corre todas sus
  // etapas y recién ahí arranca la 1. `phases[]` llega agrupado por job, así
  // que las dos rondas del `design` vienen pegadas — respetarlo hacía que el
  // waterfall se leyera como un agrupamiento por tipo de etapa.
  //
  // Invierte la premisa del plan 1957 (`round` como contador por etapa).
  const m = buildPipelineRunDetailModel(
    resp({
      phases: [
        phase({ id: 1, stage: "design", round: 0 }),
        phase({ id: 2, stage: "design", round: 1 }),
        phase({ id: 3, stage: "execute", round: 0 }),
        phase({ id: 4, stage: "validate", round: 0 }),
        phase({ id: 5, stage: "execute", round: 1 }),
      ],
    }),
  );
  assert.deepEqual(
    m.stageGroups.map((g) => `${g.stage}:${g.round}`),
    ["design:0", "execute:0", "validate:0", "design:1", "execute:1"],
  );
});

test("dentro de una ronda se conserva el orden de aparición", () => {
  // El sort es estable: entre grupos de la MISMA ronda no hay criterio propio
  // y manda cómo vinieron. Sin esto, `validate` podría subir antes que
  // `execute` según el motor.
  const m = buildPipelineRunDetailModel(
    resp({
      phases: [
        phase({ id: 1, stage: "execute", round: 0 }),
        phase({ id: 2, stage: "validate", round: 0 }),
        phase({ id: 3, stage: "document", round: 0 }),
      ],
    }),
  );
  assert.deepEqual(
    m.stageGroups.map((g) => g.stage),
    ["execute", "validate", "document"],
  );
});

test("los grupos sin round van antes de la ronda 0", () => {
  // Feasibility / triage corren antes de que arranque la primera ronda.
  const m = buildPipelineRunDetailModel(
    resp({
      phases: [
        phase({ id: 1, stage: "execute", round: 1 }),
        phase({ id: 2, stage: "triage", round: null }),
        phase({ id: 3, stage: "execute", round: 0 }),
      ],
    }),
  );
  assert.deepEqual(
    m.stageGroups.map((g) => `${g.stage}:${g.round}`),
    ["triage:null", "execute:0", "execute:1"],
  );
});

test("los grupos sin etapa van al final", () => {
  const m = buildPipelineRunDetailModel(
    resp({
      phases: [
        phase({ id: 1, stage: null, round: 0 }),
        phase({ id: 2, stage: "execute", round: 0 }),
      ],
    }),
  );
  assert.equal(m.stageGroups.at(-1).stage, null);
});

test("el grupo junta los modelos distintos que corrieron adentro", () => {
  const m = buildPipelineRunDetailModel(
    resp({
      phases: [
        phase({ id: 1, model: "sonnet" }),
        phase({ id: 2, model: "opus" }),
        phase({ id: 3, model: "sonnet" }),
      ],
    }),
  );
  assert.deepEqual(m.stageGroups[0].models, ["sonnet", "opus"]);
});

// ─── Estado del run ───

test("isRunning: finished_at null = sigue vivo", () => {
  assert.equal(
    buildPipelineRunDetailModel(resp({ run: run({ finished_at: null }) })).isRunning,
    true,
  );
  assert.equal(buildPipelineRunDetailModel(resp()).isRunning, false);
});

test("defensivo: un payload mutilado no tira", () => {
  const m = buildPipelineRunDetailModel({ run: run() } as PipelineRunDetailResponse);
  assert.deepEqual(m.rows, []);
  assert.deepEqual(m.stageGroups, []);
  assert.deepEqual(m.humanWaitSegments, []);
  assert.equal(m.duplicateCount, 0);
  assert.equal(m.timelineMode, "derived");
  assert.equal(m.canShowTimeline, false);
});

// ─── Runner ───

let pass = 0;
let fail = 0;
for (const c of cases) {
  try {
    c.run();
    pass++;
    console.log(`  ok  ${c.name}`);
  } catch (err) {
    fail++;
    console.log(`  FAIL  ${c.name}`);
    console.log(`         ${err instanceof Error ? err.message : String(err)}`);
    if (err instanceof Error && err.stack) console.log(err.stack);
  }
}
console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
