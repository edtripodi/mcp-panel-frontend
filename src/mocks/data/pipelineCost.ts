// Dataset de "corridas" del pipeline automático (triage → diseño → feature /
// fix) para la vista de costos de `/infraestructura?stack=pipeline`
// (`views/pipeline-cost/`). Es un dataset SEPARADO de `fixJobs`/`featureJobs`
// de `pipeline.ts` — ésos modelan el detalle operativo de UN job puntual
// (bandejas de `/feature-requests?tab=pipeline`); acá modelamos el costo
// agregado por TICKET (plan), que es la unidad de la factura.
//
// Un "run" = un Plan(kind∈{bug,feature_request}) con scope de service, con
// costo/tokens/fases sintéticos generados una sola vez al cargar el módulo.

import type {
  PipelineCostPhaseEntry,
  PipelineRunEvent,
  PipelineRunJobRef,
  PipelineRunListItem,
  PipelineRunOutcome,
  PipelineRunPhase,
  PipelineRunQuestion,
  PipelineRunRoundEntry,
  PlanPriority,
} from "../../api/types";
import { devById, humanDevIds } from "./catalog";
import { plans } from "./plans";
import {
  DAY, HOUR, chance, fakeSha, int, isoAt, makeSeq, pick,
} from "./rng";

const phaseSeq = makeSeq(97000);
const jobRefSeq = makeSeq(98000);

const MODELS = ["opus", "sonnet", "haiku"] as const;

/** Plantilla de fases por kind. Cada entrada es `[phase, stage]`; se repite
 *  una vez por `round`. La fase `triage` corre una sola vez (fuera del loop
 *  de rounds), como en `fixJobs`/`featureJobs`. */
const BUG_ROUND_PHASES: Array<[string, string]> = [
  ["fixer", "fix"],
  ["v1", "fix"],
  ["v2", "fix"],
  ["v3", "fix"],
];
const FEATURE_ROUND_PHASES: Array<[string, string]> = [
  ["implement", "feature"],
  ["v1", "feature"],
  ["v2", "feature"],
  ["v3", "feature"],
];
const DESIGN_PHASES: Array<[string, string]> = [
  ["design", "design"],
  ["design_review", "design"],
];

function outcomeFor(status: string): PipelineRunOutcome {
  switch (status) {
    case "fixed":
    case "done":
      return chance(0.85) ? "merged" : "no_fix_needed";
    case "ready_review":
      return "ready_review";
    case "need_human":
    case "answered":
      return "needs_human";
    case "cancelled":
      return chance(0.5) ? "cancelled" : "blocked";
    default:
      return "running";
  }
}

interface RunBuild {
  item: PipelineRunListItem;
  phases: PipelineRunPhase[];
  jobs: PipelineRunJobRef[];
  questions: PipelineRunQuestion[];
  events: PipelineRunEvent[];
}

function makePhase(
  phase: string,
  stage: string,
  round: number | null,
  atMs: number,
  jobIds: { fix: number | null; feature: number | null; triage: number | null; design: number | null },
): PipelineRunPhase {
  const durationS = int(30, 900);
  const model = pick(MODELS);
  const inputTokens = int(2000, 60000);
  const outputTokens = int(200, 8000);
  return {
    id: phaseSeq(),
    phase,
    stage,
    round,
    model,
    outcome: chance(0.85) ? "success" : pick(["fail", "needs_human"]),
    started_at: isoAt(atMs),
    ended_at: isoAt(atMs + durationS * 1000),
    exact_start: true,
    duration_s: durationS,
    gap_before_s: null,
    overlaps_previous: false,
    num_turns: int(3, 40),
    cost_usd: Number((inputTokens * 0.000003 + outputTokens * 0.000015).toFixed(4)),
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    cache_read_tokens: int(0, 20000),
    cache_creation_tokens: int(0, 5000),
    has_transcript: chance(0.9),
    worker: `worker-${int(1, 3)}`,
    base_sha: fakeSha().slice(0, 12),
    job: jobIds,
    duplicate_of: null,
  };
}

function buildRun(plan: (typeof plans)[number]): RunBuild | null {
  if (plan.kind !== "bug" && plan.kind !== "feature_request") return null;
  if (plan.scope_type !== "service") return null;

  const createdMs = Date.parse(plan.created_at);
  const terminal = ["fixed", "done", "cancelled"].includes(plan.status);
  const running = plan.status === "in_progress" || plan.status === "triaging";
  const rounds = int(1, plan.kind === "bug" ? 3 : 2);

  const triageJobId = jobRefSeq();
  const fixJobId = plan.kind === "bug" ? jobRefSeq() : null;
  const designJobId = plan.kind === "feature_request" && chance(0.6) ? jobRefSeq() : null;
  const featureJobId = plan.kind === "feature_request" ? jobRefSeq() : null;

  const phases: PipelineRunPhase[] = [];
  let cursor = createdMs + int(1, 20) * 60_000;

  phases.push(makePhase("triage", "triage", null, cursor, {
    fix: null, feature: null, triage: triageJobId, design: null,
  }));
  cursor += int(60, 600) * 1000;

  if (designJobId) {
    for (const [phase, stage] of DESIGN_PHASES) {
      phases.push(makePhase(phase, stage, null, cursor, {
        fix: null, feature: null, triage: null, design: designJobId,
      }));
      cursor += int(60, 900) * 1000;
    }
  }

  const roundTemplate = plan.kind === "bug" ? BUG_ROUND_PHASES : FEATURE_ROUND_PHASES;
  for (let r = 1; r <= rounds; r++) {
    for (const [phase, stage] of roundTemplate) {
      phases.push(makePhase(phase, stage, r, cursor, {
        fix: fixJobId,
        feature: featureJobId,
        triage: null,
        design: null,
      }));
      cursor += int(60, 1200) * 1000;
    }
  }

  const finishedMs = terminal ? cursor : null;
  const lastActivityMs = finishedMs ?? cursor;

  const agentTimeS = phases.reduce((s, p) => s + (p.duration_s ?? 0), 0);
  const idleTimeS = int(0, agentTimeS * 3);
  const wallTimeS = agentTimeS + idleTimeS;
  const inputTokens = phases.reduce((s, p) => s + (p.input_tokens ?? 0), 0);
  const outputTokens = phases.reduce((s, p) => s + (p.output_tokens ?? 0), 0);
  const costUsd = Number(phases.reduce((s, p) => s + (p.cost_usd ?? 0), 0).toFixed(4));
  const models = Array.from(new Set(phases.map((p) => p.model).filter((m): m is string => m != null)));

  const topPhase = phases.reduce<PipelineRunPhase | null>(
    (best, p) => (best == null || (p.cost_usd ?? 0) > (best.cost_usd ?? 0) ? p : best),
    null,
  );

  const generations = int(rounds, rounds + 2);
  const workers = chance(0.1) ? 2 : 1;
  const workDiscarded = generations > rounds + 1;

  const questionsTotal = chance(0.4) ? int(1, 3) : 0;
  const questionsOpen = plan.status === "need_human" || plan.status === "answered"
    ? int(1, questionsTotal || 1)
    : 0;

  const questions: PipelineRunQuestion[] = Array.from(
    { length: questionsTotal },
    (_, i) => {
      const askedMs = createdMs + int(1, 10) * HOUR;
      const answered = i >= questionsOpen;
      return {
        id: phaseSeq(),
        job_kind: plan.kind === "bug" ? "fix" : "feature",
        job_id: (fixJobId ?? featureJobId ?? triageJobId)!,
        round: chance(0.7) ? int(1, rounds) : null,
        kind: pick(["clarify_scope", "approve_design", "confirm_fix"]),
        status: answered ? "answered" : "open",
        synthetic: false,
        asked_at: isoAt(askedMs),
        answered_at: answered ? isoAt(askedMs + int(1, 20) * HOUR) : null,
        answered_by: answered ? devById(pick(humanDevIds))!.email : null,
        wait_s: answered ? int(600, 72000) : null,
      };
    },
  );

  const jobs: PipelineRunJobRef[] = [];
  const pushJob = (kind: string, id: number, status: string) => jobs.push({
    kind,
    id,
    status,
    attempts: 1,
    rounds: kind === "fix" || kind === "feature" ? rounds : null,
    requested_at: isoAt(createdMs),
    picked_at: isoAt(createdMs + int(1, 30) * 60_000),
    finished_at: finishedMs ? isoAt(finishedMs) : null,
    queue_wait_s: int(10, 600),
    last_error: plan.status === "cancelled" ? "worker abortó la corrida" : null,
  });
  pushJob("triage", triageJobId, "done");
  if (designJobId) pushJob("design", designJobId, terminal ? "done" : "running");
  if (fixJobId) pushJob("fix", fixJobId, terminal ? "done" : running ? "running" : "queued");
  if (featureJobId) pushJob("feature", featureJobId, terminal ? "done" : running ? "running" : "queued");

  const events: PipelineRunEvent[] = [
    { kind: "triage_started", actor: null, ts: isoAt(createdMs), payload: null },
    ...(finishedMs
      ? [{ kind: "run_finished", actor: "bot", ts: isoAt(finishedMs), payload: { outcome: outcomeFor(plan.status) } }]
      : []),
  ];

  const item: PipelineRunListItem = {
    plan_id: plan.id,
    kind: plan.kind,
    title: plan.title,
    service_slug: plan.scope_id,
    scope: `service:${plan.scope_id}`,
    priority: plan.priority as PlanPriority | null,
    plan_status: plan.status,
    outcome: outcomeFor(plan.status),
    sprint_id: plan.sprint_id ?? null,
    cost_usd: costUsd,
    turns: phases.reduce((s, p) => s + (p.num_turns ?? 0), 0),
    exec_count: phases.length,
    rounds,
    generations,
    workers,
    work_discarded: workDiscarded,
    agent_time_s: agentTimeS,
    wall_time_s: wallTimeS,
    idle_time_s: idleTimeS,
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    models,
    questions_total: questionsTotal,
    questions_open: questionsOpen,
    jobs: {
      triage: 1,
      design: designJobId ? 1 : 0,
      fix: fixJobId ? 1 : 0,
      feature: featureJobId ? 1 : 0,
    },
    started_at: isoAt(createdMs),
    finished_at: finishedMs ? isoAt(finishedMs) : null,
    last_activity_at: isoAt(lastActivityMs),
    top_phase: topPhase
      ? { phase: topPhase.phase, stage: topPhase.stage ?? "fix", cost_usd: topPhase.cost_usd ?? 0 }
      : null,
  };

  return { item, phases, jobs, questions, events };
}

const builds = plans
  .map(buildRun)
  .filter((b): b is RunBuild => b != null);

export const pipelineRuns: PipelineRunListItem[] = builds.map((b) => b.item);
export const pipelineRunPhasesByPlanId = new Map<number, PipelineRunPhase[]>(
  builds.map((b) => [b.item.plan_id, b.phases]),
);
export const pipelineRunJobsByPlanId = new Map<number, PipelineRunJobRef[]>(
  builds.map((b) => [b.item.plan_id, b.jobs]),
);
export const pipelineRunQuestionsByPlanId = new Map<number, PipelineRunQuestion[]>(
  builds.map((b) => [b.item.plan_id, b.questions]),
);
export const pipelineRunEventsByPlanId = new Map<number, PipelineRunEvent[]>(
  builds.map((b) => [b.item.plan_id, b.events]),
);

/** Agrega un array de fases en un mapa `{clave → PipelineCostPhaseEntry}`,
 *  usado tanto para `by_phase`/`by_stage`/`by_model` del summary como del
 *  detalle (misma lógica, distinta clave de agrupación). */
export function groupPhases(
  phases: PipelineRunPhase[],
  keyOf: (p: PipelineRunPhase) => string | null,
): Record<string, PipelineCostPhaseEntry> {
  const out: Record<string, PipelineCostPhaseEntry> = {};
  for (const p of phases) {
    const key = keyOf(p);
    if (key == null) continue;
    const entry = out[key] ?? { cost_usd: 0, num_turns: 0, duration_s: 0, count: 0 };
    entry.cost_usd = Number((entry.cost_usd + (p.cost_usd ?? 0)).toFixed(4));
    entry.num_turns += p.num_turns ?? 0;
    entry.duration_s += p.duration_s ?? 0;
    entry.count += 1;
    out[key] = entry;
  }
  return out;
}

export function groupByRound(phases: PipelineRunPhase[]): PipelineRunRoundEntry[] {
  const byRound = groupPhases(
    phases.filter((p) => p.round != null),
    (p) => String(p.round),
  );
  return Object.entries(byRound)
    .map(([round, entry]) => ({ ...entry, round: Number(round) }))
    .sort((a, b) => a.round - b.round);
}

export { DAY };
