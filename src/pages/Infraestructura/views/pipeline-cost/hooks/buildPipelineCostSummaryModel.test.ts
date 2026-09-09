import assert from "node:assert/strict";
import type {
  PipelineCostSummaryResponse,
  PipelineRunsTotals,
} from "../../../../../api/types";
import { buildPipelineCostSummaryModel } from "./buildPipelineCostSummaryModel";

type Case = { name: string; run: () => void };
const cases: Case[] = [];
const test = (name: string, run: () => void) => cases.push({ name, run });

const totals = (patch: Partial<PipelineRunsTotals> = {}): PipelineRunsTotals => ({
  runs: 10,
  cost_usd: 100,
  avg_cost_usd: 10,
  turns: 500,
  exec_count: 40,
  agent_time_s: 3000,
  wall_time_s: 10000,
  idle_time_s: 7000,
  by_kind: {},
  by_outcome: {},
  ...patch,
});

const resp = (
  patch: Partial<PipelineCostSummaryResponse> = {},
): PipelineCostSummaryResponse => ({
  totals: totals(),
  bucket: "day",
  dedupe: true,
  by_service: {},
  by_phase: {},
  by_stage: {},
  by_model: {},
  by_period: [],
  top_runs: [],
  duplicates: { rows: 0, cost_usd: 0 },
  ...patch,
});

// ─── Las DOS formas de breakdown ───
//
// El hallazgo central de la fase 1: `by_service` y `by_stage` tienen claves
// distintas para el mismo concepto. Si el adaptador se equivoca, el campo cae
// a `undefined` → 0 y el chart dibuja barras en cero sin ningún error.

test("by_service: adapta runs/turns/agent_time_s (su forma propia)", () => {
  const m = buildPipelineCostSummaryModel(
    resp({
      by_service: {
        gotita: {
          runs: 21, cost_usd: 336.16, turns: 5685,
          agent_time_s: 45022, idle_time_s: 2685637,
        },
      },
    }),
  );
  const s = m.byService[0];
  assert.equal(s.key, "gotita");
  assert.equal(s.costUsd, 336.16);
  assert.equal(s.count, 21, "count debe salir de `runs`");
  assert.equal(s.turns, 5685);
  assert.equal(s.durationS, 45022, "durationS debe salir de `agent_time_s`");
  assert.equal(s.idleS, 2685637);
});

test("by_stage: adapta count/num_turns/duration_s (la OTRA forma)", () => {
  const m = buildPipelineCostSummaryModel(
    resp({
      by_stage: {
        execute: {
          cost_usd: 841.41, num_turns: 11007, duration_s: 87340, count: 203,
        },
      },
    }),
  );
  const s = m.byStage[0];
  assert.equal(s.costUsd, 841.41);
  assert.equal(s.count, 203, "count debe salir de `count`");
  assert.equal(s.turns, 11007, "turns debe salir de `num_turns`");
  assert.equal(s.durationS, 87340, "durationS debe salir de `duration_s`");
  assert.equal(s.idleS, 0, "by_stage no tiene idle");
});

// ─── `mcp` en US$0 ───

test("by_service: la entrada en US$0 se PRESERVA", () => {
  // Si la filtráramos (como hace FixJobCostDonut), un service real
  // desaparecería de la vista y se leería como bug de datos.
  const m = buildPipelineCostSummaryModel(
    resp({
      by_service: {
        integraciones: {
          runs: 48, cost_usd: 887.15, turns: 17014,
          agent_time_s: 120867, idle_time_s: 5728431,
        },
        mcp: {
          runs: 2, cost_usd: 0, turns: 0, agent_time_s: 0, idle_time_s: 0,
        },
      },
    }),
  );
  assert.equal(m.byService.length, 2);
  const mcp = m.byService.find((s) => s.key === "mcp");
  assert.ok(mcp, "`mcp` tiene que seguir en la lista");
  assert.equal(mcp.costUsd, 0);
  assert.equal(mcp.pct, 0);
  assert.equal(mcp.avgCostPerUnit, 0, "0/2 = 0, no NaN");
});

// ─── Orden ───

test("by_service / by_model: orden por costo descendente", () => {
  const m = buildPipelineCostSummaryModel(
    resp({
      by_model: {
        haiku: { cost_usd: 42.5, num_turns: 4785, duration_s: 19738, count: 173 },
        sonnet: { cost_usd: 1612.4, num_turns: 28391, duration_s: 220260, count: 810 },
        opus: { cost_usd: 574.7, num_turns: 5919, duration_s: 63466, count: 315 },
      },
    }),
  );
  assert.deepEqual(m.byModel.map((s) => s.key), ["sonnet", "opus", "haiku"]);
});

test("by_stage: orden de FLUJO REAL, no por costo ni alfabético", () => {
  const m = buildPipelineCostSummaryModel(
    resp({
      by_stage: {
        document: { cost_usd: 14.5, num_turns: 307, duration_s: 2004, count: 22 },
        execute: { cost_usd: 841.4, num_turns: 11007, duration_s: 87340, count: 203 },
        triage: { cost_usd: 0.4, num_turns: 9, duration_s: 45, count: 1 },
        verify: { cost_usd: 100, num_turns: 500, duration_s: 5000, count: 30 },
        design: { cost_usd: 97.4, num_turns: 824, duration_s: 12701, count: 54 },
      },
    }),
  );
  assert.deepEqual(m.byStage.map((s) => s.key), [
    "triage", "design", "execute", "verify", "document",
  ]);
});

test("by_stage: una etapa desconocida va al final, no rompe el orden", () => {
  const m = buildPipelineCostSummaryModel(
    resp({
      by_stage: {
        etapa_nueva_del_be: { cost_usd: 999, num_turns: 1, duration_s: 1, count: 1 },
        triage: { cost_usd: 1, num_turns: 1, duration_s: 1, count: 1 },
      },
    }),
  );
  assert.deepEqual(m.byStage.map((s) => s.key), ["triage", "etapa_nueva_del_be"]);
});

test("orden determinístico: dos entradas del mismo costo desempatan alfabético", () => {
  const m = buildPipelineCostSummaryModel(
    resp({
      by_service: {
        zeta: { runs: 1, cost_usd: 0, turns: 0, agent_time_s: 0, idle_time_s: 0 },
        alfa: { runs: 1, cost_usd: 0, turns: 0, agent_time_s: 0, idle_time_s: 0 },
      },
    }),
  );
  assert.deepEqual(m.byService.map((s) => s.key), ["alfa", "zeta"]);
});

// ─── Porcentajes y promedios ───

test("pct: se calcula sobre el total de SU dimensión", () => {
  const m = buildPipelineCostSummaryModel(
    resp({
      by_model: {
        a: { cost_usd: 75, num_turns: 0, duration_s: 0, count: 3 },
        b: { cost_usd: 25, num_turns: 0, duration_s: 0, count: 1 },
      },
    }),
  );
  assert.equal(m.byModel[0].pct, 75);
  assert.equal(m.byModel[1].pct, 25);
});

test("pct: dimensión que suma 0 no produce NaN", () => {
  const m = buildPipelineCostSummaryModel(
    resp({
      by_model: {
        a: { cost_usd: 0, num_turns: 0, duration_s: 0, count: 0 },
      },
    }),
  );
  assert.equal(m.byModel[0].pct, 0);
  assert.equal(Number.isNaN(m.byModel[0].pct), false);
});

test("avgCostPerUnit: count 0 da 0, nunca Infinity", () => {
  const m = buildPipelineCostSummaryModel(
    resp({
      by_stage: {
        raro: { cost_usd: 10, num_turns: 0, duration_s: 0, count: 0 },
      },
    }),
  );
  assert.equal(m.byStage[0].avgCostPerUnit, 0);
  assert.equal(Number.isFinite(m.byStage[0].avgCostPerUnit), true);
});

test("avgCostPerUnit: es la métrica de eficiencia, no el total", () => {
  const m = buildPipelineCostSummaryModel(
    resp({
      by_stage: {
        // `design` gasta menos en total pero MUCHO más por corrida.
        execute: { cost_usd: 800, num_turns: 0, duration_s: 0, count: 200 },
        design: { cost_usd: 100, num_turns: 0, duration_s: 0, count: 5 },
      },
    }),
  );
  const design = m.byStage.find((s) => s.key === "design");
  const execute = m.byStage.find((s) => s.key === "execute");
  assert.equal(execute.avgCostPerUnit, 4);
  assert.equal(design.avgCostPerUnit, 20);
  assert.ok(design.avgCostPerUnit > execute.avgCostPerUnit);
});

// ─── Serie temporal ───

test("by_period: se ordena cronológicamente aunque llegue desordenado", () => {
  const m = buildPipelineCostSummaryModel(
    resp({
      by_period: [
        { period: "2026-07-30", runs: 3, cost_usd: 30, turns: 694, agent_time_s: 4448 },
        { period: "2026-06-20", runs: 1, cost_usd: 0, turns: 0, agent_time_s: 0 },
        { period: "2026-07-01", runs: 7, cost_usd: 44, turns: 691, agent_time_s: 5428 },
      ],
    }),
  );
  assert.deepEqual(m.byPeriod.map((p) => p.period), [
    "2026-06-20", "2026-07-01", "2026-07-30",
  ]);
});

// ─── Composición del tiempo ───

test("timeComposition: agent + idle sobre el wall", () => {
  const m = buildPipelineCostSummaryModel(
    resp({ totals: totals({ agent_time_s: 3000, wall_time_s: 10000, idle_time_s: 7000 }) }),
  );
  const t = m.timeComposition;
  assert.equal(t.wallS, 10000);
  assert.equal(t.agentPct, 30);
  assert.equal(t.idlePct, 70);
});

test("timeComposition: wall inconsistente no desborda el strip", () => {
  // Si el backend devolviera un wall menor que agent+idle, los segmentos
  // sumarían más de 100% y se saldrían del contenedor.
  const m = buildPipelineCostSummaryModel(
    resp({ totals: totals({ agent_time_s: 800, wall_time_s: 100, idle_time_s: 400 }) }),
  );
  const t = m.timeComposition;
  assert.equal(t.wallS, 1200);
  assert.ok(t.agentPct + t.idlePct <= 100.0001);
});

test("timeComposition: todo en cero no produce NaN", () => {
  const m = buildPipelineCostSummaryModel(
    resp({ totals: totals({ agent_time_s: 0, wall_time_s: 0, idle_time_s: 0 }) }),
  );
  assert.equal(m.timeComposition.agentPct, 0);
  assert.equal(m.timeComposition.idlePct, 0);
});

// ─── Duplicados ───

test("duplicates: lee `rows` (la clave del summary), no `count`", () => {
  const m = buildPipelineCostSummaryModel(
    resp({ duplicates: { rows: 58, cost_usd: 140.76 } }),
  );
  assert.equal(m.duplicates.rows, 58);
  assert.equal(m.duplicates.costUsd, 140.76);
});

test("duplicates: pctOfTotal contra el costo total", () => {
  const m = buildPipelineCostSummaryModel(
    resp({
      totals: totals({ cost_usd: 1000 }),
      duplicates: { rows: 10, cost_usd: 40 },
    }),
  );
  assert.equal(m.duplicates.pctOfTotal, 4);
});

test("duplicates: costo total 0 no produce NaN", () => {
  const m = buildPipelineCostSummaryModel(
    resp({
      totals: totals({ cost_usd: 0 }),
      duplicates: { rows: 3, cost_usd: 5 },
    }),
  );
  assert.equal(m.duplicates.pctOfTotal, 0);
});

// ─── Top-N y vacíos ───

test("topRuns: passthrough, sin recortar ni reordenar", () => {
  const run = { plan_id: 1957, cost_usd: 287.8 } as never;
  const m = buildPipelineCostSummaryModel(resp({ top_runs: [run, run, run] }));
  assert.equal(m.topRuns.length, 3);
});

test("isEmpty: true sólo cuando no hay ni una corrida", () => {
  assert.equal(buildPipelineCostSummaryModel(resp()).isEmpty, false);
  assert.equal(
    buildPipelineCostSummaryModel(resp({ totals: totals({ runs: 0 }) })).isEmpty,
    true,
  );
});

test("defensivo: breakdowns ausentes no explotan", () => {
  const broken = {
    totals: totals(),
    bucket: "day",
    dedupe: true,
  } as unknown as PipelineCostSummaryResponse;
  const m = buildPipelineCostSummaryModel(broken);
  assert.deepEqual(m.byService, []);
  assert.deepEqual(m.byStage, []);
  assert.deepEqual(m.byModel, []);
  assert.deepEqual(m.byPeriod, []);
  assert.deepEqual(m.topRuns, []);
  assert.equal(m.duplicates.rows, 0);
});

test("defensivo: un cost_usd null del backend cuenta como 0", () => {
  const m = buildPipelineCostSummaryModel(
    resp({
      by_model: {
        a: { cost_usd: null, num_turns: null, duration_s: null, count: null },
      } as never,
    }),
  );
  assert.equal(m.byModel[0].costUsd, 0);
  assert.equal(m.byModel[0].count, 0);
});

test("dedupe: sólo `false` explícito lo apaga", () => {
  assert.equal(buildPipelineCostSummaryModel(resp({ dedupe: true })).dedupe, true);
  assert.equal(buildPipelineCostSummaryModel(resp({ dedupe: false })).dedupe, false);
  assert.equal(
    buildPipelineCostSummaryModel(
      resp({ dedupe: undefined as never }),
    ).dedupe,
    true,
  );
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
