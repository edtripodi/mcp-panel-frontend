// Pipeline del auto-fixer: fix_jobs (bugs), triage_jobs, design_jobs y
// feature_jobs (features). Cada job cuelga de un plan del dataset y, cuando
// corresponde, escribe `plan.pipeline` para que los listados muestren la
// columna de estado y los chips de "pendiente humano".

import type {
  DesignJob,
  FeatureJob,
  FeatureVerdictEntry,
  FixJob,
  FixJobPhase,
  FixJobCostSummary,
  FixJobRound,
  PipelineQuestion,
  PlanPendingKind,
  PlanPipelineAwaiting,
  PlanPipelineState,
  TriageClassification,
  TriageJob,
} from "../../api/types";
import { plans, planById } from "./plans";
import { serviceSlugs } from "./catalog";
import {
  DAY,
  HOUR,
  MINUTE,
  chance,
  fakeSha,
  int,
  isoAt,
  makeSeq,
  pick,
  rng,
} from "./rng";

export const fixJobSeq = makeSeq(5000);
export const triageJobSeq = makeSeq(6000);
export const designJobSeq = makeSeq(7000);
export const featureJobSeq = makeSeq(8000);
export const phaseSeq = makeSeq(90000);
export const questionSeq = makeSeq(95000);

const MODELS = ["opus", "sonnet", "haiku"] as const;

// ---- Fix jobs ------------------------------------------------------------

function makePhases(jobId: number, rounds: number, startMs: number): FixJobPhase[] {
  const out: FixJobPhase[] = [];
  let cursor = startMs;

  const phase = (
    kind: string,
    roundIdx: number | null,
    outcome: string | null,
    fixJobId: number | null,
  ): FixJobPhase => {
    cursor += int(2, 12) * MINUTE;
    const inTok = int(8_000, 60_000);
    const outTok = int(500, 6_000);
    return {
      id: phaseSeq(),
      phase: kind,
      round_idx: roundIdx,
      model: pick(MODELS),
      outcome,
      input_md: `### Prompt de la fase \`${kind}\`\n\nContexto del bug, diff acumulado y salida de los validadores previos.\n\n(~${Math.round(inTok / 250)} líneas de contexto)`,
      result_md: `**Veredicto:** ${outcome ?? "sin resultado"}\n\nSe evaluó el diff contra los criterios de la fase.`,
      has_transcript: chance(0.7),
      input_tokens: inTok,
      output_tokens: outTok,
      cache_read_tokens: int(0, 40_000),
      cache_creation_tokens: int(0, 12_000),
      num_turns: int(2, 18),
      duration_s: int(20, 400),
      cost_usd: Number((inTok * 0.000003 + outTok * 0.000015).toFixed(4)),
      fix_job_id: fixJobId,
      created_at: new Date(cursor).toISOString(),
    };
  };

  out.push(phase("triage", null, pick(["bug", "acceptable_mod"]), null));
  for (let r = 0; r < rounds; r++) {
    out.push(phase("fixer", r, pick(["success", "fail", "needs_human"]), jobId));
    out.push(phase("v1", r, pick(["pass", "fail"]), jobId));
    if (chance(0.8)) out.push(phase("v2", r, pick(["pass", "fail"]), jobId));
    if (chance(0.5)) out.push(phase("v3", r, pick(["pass", "rejected"]), jobId));
  }
  return out;
}

function costSummary(phases: FixJobPhase[]): FixJobCostSummary {
  const byPhase: FixJobCostSummary["by_phase"] = {};
  let totalCost = 0;
  let totalIn = 0;
  let totalOut = 0;
  for (const p of phases) {
    const cost = p.cost_usd ?? 0;
    totalCost += cost;
    totalIn += p.input_tokens ?? 0;
    totalOut += p.output_tokens ?? 0;
    const bucket = (byPhase[p.phase] ??= { cost_usd: 0, count: 0 });
    bucket.cost_usd = Number((bucket.cost_usd + cost).toFixed(4));
    bucket.count += 1;
  }
  return {
    total_cost_usd: Number(totalCost.toFixed(4)),
    total_input_tokens: totalIn,
    total_output_tokens: totalOut,
    by_phase: byPhase,
  };
}

function makeRounds(phases: FixJobPhase[], rounds: number): FixJobRound[] {
  const out: FixJobRound[] = [];
  for (let r = 0; r < rounds; r++) {
    const find = (kind: string) => phases.find((p) => p.phase === kind && p.round_idx === r);
    const verdict = (kind: string) => {
      const p = find(kind);
      if (!p) return null;
      return {
        outcome: p.outcome ?? "pass",
        reason: p.outcome === "fail" ? "El diff no cubre el caso reportado." : null,
      };
    };
    out.push({
      round_idx: r,
      verdicts: { v1: verdict("v1"), v2: verdict("v2"), v3: verdict("v3") },
    });
  }
  return out;
}

const DIFF_PATHS = [
  "src/api/serializers.py",
  "src/api/views.py",
  "src/core/pagination.py",
  "src/services/pricing.py",
  "tests/test_pagination.py",
  "tests/test_pricing.py",
  "src/web/components/Table.tsx",
];

function makeDiffStat() {
  const nFiles = int(1, 5);
  const files = DIFF_PATHS.slice(0, nFiles).map((path) => ({
    path,
    status: pick(["M", "M", "M", "A", "D"]),
    added: int(1, 90),
    removed: int(0, 40),
    binary: false,
  }));
  return {
    head_sha: fakeSha(),
    base_sha: fakeSha(),
    commit_subject: "fix: corrige el caso reportado y agrega cobertura",
    files_changed: files.length,
    total_added: files.reduce((a, f) => a + f.added, 0),
    total_removed: files.reduce((a, f) => a + f.removed, 0),
    files,
  };
}

const FIX_STATUSES = ["queued", "running", "verifying", "pushed", "failed", "abandoned"] as const;

export const fixJobs: FixJob[] = [];

const bugPlans = plans.filter((p) => p.kind === "bug");

bugPlans.slice(0, 14).forEach((plan, i) => {
  const id = fixJobSeq();
  const status = FIX_STATUSES[i % FIX_STATUSES.length];
  const rounds = int(1, 3);
  const startMs = Date.parse(plan.created_at) + HOUR;
  const phases = makePhases(id, rounds, startMs);
  const finished = status === "pushed" || status === "failed" || status === "abandoned";
  const outcome = status === "pushed"
    ? pick(["fixed", "merged", "no_fix_needed"] as const)
    : status === "failed"
      ? "needs_human" as const
      : null;

  fixJobs.push({
    id,
    plan_id: plan.id,
    plan_status: plan.status,
    outcome,
    service_slug: plan.scope_type === "service" ? plan.scope_id : pick(serviceSlugs),
    status,
    result_branch: finished ? `bot-fixed/${plan.id}` : null,
    result_commit: status === "pushed" ? fakeSha() : null,
    diff_stat: status === "pushed" || status === "verifying" ? makeDiffStat() : null,
    picked_at: status === "queued" ? null : new Date(startMs).toISOString(),
    finished_at: finished ? new Date(startMs + rounds * 40 * MINUTE).toISOString() : null,
    rounds: makeRounds(phases, rounds),
    phases,
    cost_summary: costSummary(phases),
    last_error: status === "failed"
      ? pick(["need_login_llm", "reaped: worker sin heartbeat", "claim_for_autofix: lease ocupado"])
      : null,
  });
});

export function fixJobById(id: number): FixJob | undefined {
  return fixJobs.find((j) => j.id === id);
}

// ---- Preguntas del ping-pong --------------------------------------------

function makeQuestions(round: number, n: number): PipelineQuestion[] {
  const prompts = [
    "¿El cambio tiene que aplicar también a los registros históricos o sólo a los nuevos?",
    "¿Qué comportamiento se espera cuando el filtro devuelve cero resultados?",
    "¿Se puede romper el contrato del endpoint o hay que mantener compatibilidad?",
    "¿El límite debe ser configurable por tenant o alcanza con una constante?",
  ];
  return Array.from({ length: n }, (_, i) => ({
    id: questionSeq(),
    round,
    kind: pick(["clarification", "decision", "validator"]),
    validator_key: chance(0.3) ? pick(["diff", "e2e_feature", "conventions"]) : null,
    prompt_md: prompts[i % prompts.length],
    context_md: chance(0.5)
      ? "El validador reportó que el caso borde no está cubierto por los tests actuales."
      : null,
    status: "open",
    answer_md: null,
    answered_at: null,
    answered_by_dev_id: null,
    synthetic: chance(0.2),
  }));
}

// ---- Triage jobs ---------------------------------------------------------

const TRIAGE_CLASSES: TriageClassification[] = [
  "bug", "acceptable_mod", "feature", "complex", "split",
];

export const triageJobs: TriageJob[] = [];

plans
  .filter((p) => p.kind === "bug" || p.kind === "feature_request")
  .slice(0, 18)
  .forEach((plan, i) => {
    const status = pick(["queued", "running", "done", "done", "done", "failed"]);
    const requested = Date.parse(plan.created_at) + 10 * MINUTE;
    triageJobs.push({
      id: triageJobSeq(),
      plan_id: plan.id,
      plan_title: plan.title,
      plan_kind: plan.kind,
      plan_status: plan.status,
      service_slug: plan.scope_type === "service" ? plan.scope_id : null,
      status,
      classification: status === "done" ? TRIAGE_CLASSES[i % TRIAGE_CLASSES.length] : null,
      classification_detail: status === "done"
        ? "El pedido tiene alcance acotado y no requiere diseño previo."
        : null,
      attempts: status === "failed" ? int(2, 3) : 1,
      last_error: status === "failed" ? "timeout esperando al worker de triage" : null,
      requested_at: new Date(requested).toISOString(),
      picked_at: status === "queued" ? null : new Date(requested + 2 * MINUTE).toISOString(),
      finished_at: status === "done" || status === "failed"
        ? new Date(requested + 9 * MINUTE).toISOString()
        : null,
    });
  });

export function triageJobById(id: number): TriageJob | undefined {
  return triageJobs.find((j) => j.id === id);
}

// ---- Design jobs ---------------------------------------------------------

const DESIGN_STATUSES = [
  "queued", "running", "awaiting_answers", "ready", "approved", "failed", "cancelled",
] as const;

export const designJobs: DesignJob[] = [];

const frPlans = plans.filter((p) => p.kind === "feature_request");

frPlans.slice(0, 12).forEach((plan, i) => {
  const status = DESIGN_STATUSES[i % DESIGN_STATUSES.length];
  const rounds = int(1, 3);
  const requested = Date.parse(plan.created_at) + 2 * HOUR;
  const hasQuestions = status === "awaiting_answers";
  const hasDesign = status === "ready" || status === "approved";

  designJobs.push({
    id: designJobSeq(),
    plan_id: plan.id,
    service_slug: plan.scope_type === "service" ? plan.scope_id : pick(serviceSlugs),
    status,
    rounds,
    plan_title: plan.title,
    plan_kind: plan.kind,
    has_questions: hasQuestions,
    has_design: hasDesign,
    questions: hasQuestions ? makeQuestions(rounds, int(1, 3)) : null,
    questions_md: hasQuestions
      ? "1. ¿El cambio aplica a registros históricos?\n2. ¿Qué se espera con cero resultados?"
      : null,
    design_md: hasDesign
      ? `## Diseño propuesto\n\nSe agrega una capa de agregación previa al listado y se expone el nuevo\ncampo en el serializer, manteniendo el contrato actual.\n\n### Impacto\n\n- 2 endpoints tocados\n- 1 migración aditiva\n- Sin breaking changes`
      : null,
    last_error: status === "failed" ? "el designer no pudo resolver el contexto del repo" : null,
    requested_at: new Date(requested).toISOString(),
    finished_at: hasDesign || status === "failed"
      ? new Date(requested + rounds * 3 * HOUR).toISOString()
      : null,
    permissions: { can_answer: true, can_approve: true },
  });
});

export function designJobById(id: number): DesignJob | undefined {
  return designJobs.find((j) => j.id === id);
}

// ---- Feature jobs --------------------------------------------------------

const FEATURE_STATUSES = [
  "queued", "implementing", "awaiting_answers", "verifying", "ready_review",
  "awaiting_merge", "need_human", "merged", "failed",
] as const;

const VALIDATOR_KEYS = ["diff", "conventions", "e2e_feature", "blast_radius", "security"];

function makeVerdicts(rounds: number): FeatureVerdictEntry[] {
  const out: FeatureVerdictEntry[] = [];
  for (let r = 1; r <= rounds; r++) {
    for (const key of VALIDATOR_KEYS) {
      if (chance(0.25)) continue;
      const state = pick(["pass", "pass", "pass", "fail", "review"]);
      out.push({
        round: r,
        validator_key: key,
        state,
        detail: state === "pass"
          ? "Sin observaciones."
          : "Se detectó un caso no cubierto por el diff.",
        report: {
          tests: ["test_listado_paginado", "test_filtro_por_fecha"],
          hallazgos: state === "pass" ? [] : ["El caso borde con cero resultados no está cubierto."],
          calls: key === "e2e_feature"
            ? [
                {
                  ok: state === "pass",
                  method: "GET",
                  api: "/api/v1/items?page=2",
                  esperado: "200 con items consistentes",
                  status_code: state === "pass" ? 200 : 500,
                  response_ms: int(40, 900),
                },
              ]
            : undefined,
          conventions: key === "conventions"
            ? [
                { regla: "Errores estructurados", cumple: true },
                { regla: "Sin filtrado en cliente", cumple: state === "pass", archivo: "src/api/views.py" },
              ]
            : undefined,
        },
        stats: key === "e2e_feature"
          ? {
              interval_sec: 5,
              samples: Array.from({ length: 6 }, (_, i) => ({
                t: i * 5,
                container: "app_web",
                mem: `${int(120, 300)}.${int(0, 9)}MiB`,
                cpu_pct: `${int(0, 40)}.${int(0, 99)}%`,
                net_io: `${int(1, 90)}kB / ${int(100, 900)}B`,
                block_io: `${int(0, 9)}MB / 0B`,
              })),
            }
          : null,
      });
    }
  }
  return out;
}

export const featureJobs: FeatureJob[] = [];

frPlans.slice(0, 14).forEach((plan, i) => {
  const status = FEATURE_STATUSES[i % FEATURE_STATUSES.length];
  const rounds = int(1, 3);
  const requested = Date.parse(plan.created_at) + 8 * HOUR;
  const awaiting = status === "awaiting_answers";
  const active = ["implementing", "verifying"].includes(status);
  const design = designJobs.find((d) => d.plan_id === plan.id);

  featureJobs.push({
    id: featureJobSeq(),
    plan_id: plan.id,
    service_slug: plan.scope_type === "service" ? plan.scope_id : pick(serviceSlugs),
    status,
    rounds,
    has_questions: awaiting,
    plan_title: plan.title,
    plan_kind: plan.kind,
    feedback_count: int(0, 3),
    branch: `auto-feature/${plan.id}`,
    result_commit: status === "merged" ? fakeSha() : chance(0.5) ? fakeSha() : null,
    design_job_id: design?.id ?? null,
    requested_at: new Date(requested).toISOString(),
    finished_at: status === "merged" || status === "failed"
      ? new Date(requested + rounds * 5 * HOUR).toISOString()
      : null,
    last_error: status === "failed" ? "los validadores no convergieron tras 3 rondas" : null,
    questions: awaiting ? makeQuestions(rounds, int(1, 2)) : null,
    questions_md: awaiting ? "1. ¿Se puede romper el contrato del endpoint?" : null,
    awaiting_kind: awaiting ? "executor" : null,
    verdicts: makeVerdicts(rounds),
    worker: active
      ? {
          host: "worker-01.local",
          pid: int(1000, 30000),
          started_at: new Date(requested).toISOString(),
          elapsed_sec: int(120, 5400),
          worktree_path: `/srv/worktrees/${plan.scope_id}/auto-feature-${plan.id}`,
          current_step: status === "verifying" ? "verifier" : "executor",
          log_tail: [
            "[executor] aplicando cambios en src/api/views.py",
            "[executor] corriendo suite de tests…",
            "[executor] 42 passed, 0 failed",
          ],
          heartbeat_at: isoAt(-int(10, 90) * 1000),
        }
      : null,
    permissions: { can_answer: true, can_approve_merge: true, can_requeue: true },
  });
});

export function featureJobById(id: number): FeatureJob | undefined {
  return featureJobs.find((j) => j.id === id);
}

// ---- Estado de pipeline embebido en los plans ---------------------------

const AWAITING_BY_STATUS: Record<string, [PlanPipelineAwaiting, PlanPendingKind]> = {
  awaiting_answers: ["answer_feature", "question"],
  ready_review: ["approve_merge", "approval"],
  awaiting_merge: ["merge", "approval"],
  need_human: ["attention", "attention"],
  failed: ["attention", "attention"],
};

function attachPipeline(
  planId: number,
  stage: PlanPipelineState["stage"],
  jobId: number,
  jobStatus: string,
): void {
  const plan = planById(planId);
  if (!plan) return;
  const mapped = AWAITING_BY_STATUS[jobStatus];
  plan.pipeline = {
    stage,
    job_id: jobId,
    job_status: jobStatus,
    awaiting: mapped?.[0] ?? null,
    pending_kind: mapped?.[1] ?? null,
    updated_at: isoAt(-int(1, 72) * HOUR),
  };
}

for (const job of featureJobs) attachPipeline(job.plan_id, "feature", job.id, job.status);
for (const job of designJobs) {
  const plan = planById(job.plan_id);
  if (plan?.pipeline) continue;
  const mapped = job.status === "awaiting_answers"
    ? (["answer_design", "question"] as const)
    : job.status === "ready"
      ? (["approve_design", "approval"] as const)
      : job.status === "failed"
        ? (["attention", "attention"] as const)
        : null;
  if (!plan) continue;
  plan.pipeline = {
    stage: "design",
    job_id: job.id,
    job_status: job.status,
    awaiting: mapped?.[0] ?? null,
    pending_kind: mapped?.[1] ?? null,
    updated_at: isoAt(-int(1, 72) * HOUR),
  };
}
for (const job of fixJobs) {
  const plan = planById(job.plan_id);
  if (!plan || plan.pipeline) continue;
  plan.pipeline = {
    stage: "fix",
    job_id: job.id,
    job_status: job.status,
    awaiting: job.status === "failed" ? "attention" : null,
    pending_kind: job.status === "failed" ? "attention" : null,
    updated_at: isoAt(-int(1, 72) * HOUR),
  };
}
for (const job of triageJobs) {
  const plan = planById(job.plan_id);
  if (!plan || plan.pipeline) continue;
  plan.pipeline = {
    stage: "triage",
    job_id: job.id,
    job_status: job.status,
    awaiting: job.status === "failed" ? "attention" : null,
    pending_kind: job.status === "failed" ? "attention" : null,
    updated_at: isoAt(-int(1, 72) * HOUR),
  };
}

export { rng, DAY };
