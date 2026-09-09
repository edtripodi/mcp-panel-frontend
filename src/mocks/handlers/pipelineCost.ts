// `/pipeline/runs*` — costo agregado por ticket para
// `/infraestructura?stack=pipeline` (`views/pipeline-cost/`). Distinto de
// `/pipeline/summary` (gates humanos abiertos, usado por el dot del nav y la
// tab Pipeline de `/feature-requests`) y de `/fix_jobs`/`feature_jobs`
// (detalle operativo de un job puntual) — acá la unidad es el TICKET
// completo, con su costo/tokens/fases sumados.

import type {
  PipelineCostSummaryResponse,
  PipelineRunDetailResponse,
  PipelineRunListItem,
  PipelineRunOrderBy,
  PipelineRunsListResponse,
  PipelineRunsTotals,
} from "../../api/types";
import { CURRENT_DEV_ID } from "../data/catalog";
import { planById } from "../data/plans";
import {
  DAY,
  groupByRound,
  groupPhases,
  pipelineRunEventsByPlanId,
  pipelineRunJobsByPlanId,
  pipelineRunPhasesByPlanId,
  pipelineRunQuestionsByPlanId,
  pipelineRuns,
} from "../data/pipelineCost";
import {
  notFound, qBool, qList, qNum, qStr, type MockRequest,
} from "../http";
import { route } from "../router";

function matchesFilters(item: PipelineRunListItem, req: MockRequest): boolean {
  const kinds = qList(req, "kind");
  if (kinds.length > 0 && !kinds.includes(item.kind)) return false;

  const outcomes = qList(req, "outcome");
  if (outcomes.length > 0 && !outcomes.includes(item.outcome)) return false;

  const planStatus = qStr(req, "plan_status");
  if (planStatus && item.plan_status !== planStatus) return false;

  const planPriority = qStr(req, "plan_priority");
  if (planPriority && item.priority !== planPriority) return false;

  const serviceSlug = qStr(req, "service_slug");
  if (serviceSlug && item.service_slug !== serviceSlug) return false;

  const scopeType = qStr(req, "scope_type");
  if (scopeType && scopeType !== "service") return false;
  const scopeId = qStr(req, "scope_id");
  if (scopeId && item.service_slug !== scopeId) return false;

  const startedSince = qStr(req, "started_since");
  if (startedSince && (!item.started_at || item.started_at < startedSince)) return false;
  const startedUntil = qStr(req, "started_until");
  if (startedUntil && (!item.started_at || item.started_at >= startedUntil)) return false;
  const finishedSince = qStr(req, "finished_since");
  if (finishedSince && (!item.finished_at || item.finished_at < finishedSince)) return false;
  const finishedUntil = qStr(req, "finished_until");
  if (finishedUntil && (!item.finished_at || item.finished_at >= finishedUntil)) return false;

  const costGte = qNum(req, "cost_usd__gte");
  if (costGte != null && (item.cost_usd ?? 0) < costGte) return false;
  const costLte = qNum(req, "cost_usd__lte");
  if (costLte != null && (item.cost_usd ?? 0) > costLte) return false;
  const turnsGte = qNum(req, "turns__gte");
  if (turnsGte != null && (item.turns ?? 0) < turnsGte) return false;
  const wallGte = qNum(req, "wall_time_s__gte");
  if (wallGte != null && (item.wall_time_s ?? 0) < wallGte) return false;
  const wallLte = qNum(req, "wall_time_s__lte");
  if (wallLte != null && (item.wall_time_s ?? 0) > wallLte) return false;
  const agentGte = qNum(req, "agent_time_s__gte");
  if (agentGte != null && (item.agent_time_s ?? 0) < agentGte) return false;
  const idleGte = qNum(req, "idle_time_s__gte");
  if (idleGte != null && (item.idle_time_s ?? 0) < idleGte) return false;
  const roundsGte = qNum(req, "rounds__gte");
  if (roundsGte != null && (item.rounds ?? 0) < roundsGte) return false;
  const execGte = qNum(req, "exec_count__gte");
  if (execGte != null && (item.exec_count ?? 0) < execGte) return false;
  const sprintId = qNum(req, "sprint_id");
  if (sprintId != null && item.sprint_id !== sprintId) return false;

  if (qBool(req, "has_questions") && item.questions_total === 0) return false;
  if (qBool(req, "work_discarded") && !item.work_discarded) return false;
  if (qBool(req, "multi_worker") && (item.workers ?? 1) <= 1) return false;
  if (qBool(req, "awaiting_human") && item.questions_open === 0) return false;

  const authorEmail = qStr(req, "author_email");
  const assigneeEmail = qStr(req, "assignee_email");
  const mineOnly = qBool(req, "mine_only");
  if (authorEmail || assigneeEmail || mineOnly) {
    const plan = planById(item.plan_id);
    if (!plan) return false;
    if (authorEmail && plan.author?.email !== authorEmail) return false;
    if (assigneeEmail && plan.assignee?.email !== assigneeEmail) return false;
    if (mineOnly
      && plan.author_dev_id !== CURRENT_DEV_ID
      && plan.assigned_dev_id !== CURRENT_DEV_ID) return false;
  }

  return true;
}

function filteredRuns(req: MockRequest): PipelineRunListItem[] {
  return pipelineRuns.filter((item) => matchesFilters(item, req));
}

function computeTotals(items: PipelineRunListItem[]): PipelineRunsTotals {
  const byKind: PipelineRunsTotals["by_kind"] = {};
  const byOutcome: PipelineRunsTotals["by_outcome"] = {};
  let cost = 0;
  let turns = 0;
  let execCount = 0;
  let agentTime = 0;
  let wallTime = 0;
  let idleTime = 0;
  for (const it of items) {
    cost += it.cost_usd ?? 0;
    turns += it.turns ?? 0;
    execCount += it.exec_count ?? 0;
    agentTime += it.agent_time_s ?? 0;
    wallTime += it.wall_time_s ?? 0;
    idleTime += it.idle_time_s ?? 0;
    const k = byKind[it.kind] ?? { runs: 0, cost_usd: 0 };
    k.runs += 1;
    k.cost_usd = Number((k.cost_usd + (it.cost_usd ?? 0)).toFixed(4));
    byKind[it.kind] = k;
    const o = byOutcome[it.outcome] ?? { runs: 0, cost_usd: 0 };
    o.runs += 1;
    o.cost_usd = Number((o.cost_usd + (it.cost_usd ?? 0)).toFixed(4));
    byOutcome[it.outcome] = o;
  }
  return {
    runs: items.length,
    cost_usd: Number(cost.toFixed(4)),
    avg_cost_usd: items.length > 0 ? Number((cost / items.length).toFixed(4)) : 0,
    turns,
    exec_count: execCount,
    agent_time_s: agentTime,
    wall_time_s: wallTime,
    idle_time_s: idleTime,
    by_kind: byKind,
    by_outcome: byOutcome,
  };
}

function sortRuns(items: PipelineRunListItem[], orderBy: PipelineRunOrderBy): PipelineRunListItem[] {
  const desc = orderBy.startsWith("-");
  const field = (desc ? orderBy.slice(1) : orderBy) as keyof PipelineRunListItem;
  const sorted = [...items].sort((a, b) => {
    const av = a[field] as number | string | null;
    const bv = b[field] as number | string | null;
    if (av == null && bv == null) return 0;
    if (av == null) return 1;
    if (bv == null) return -1;
    if (av < bv) return -1;
    if (av > bv) return 1;
    return 0;
  });
  return desc ? sorted.reverse() : sorted;
}

route("GET /api/management/pipeline/runs", (req: MockRequest): PipelineRunsListResponse => {
  const items = filteredRuns(req);
  const totals = computeTotals(items);
  const orderBy = (qStr(req, "order_by") as PipelineRunOrderBy) ?? "-last_activity_at";
  const sorted = sortRuns(items, orderBy);

  const page = Math.max(1, qNum(req, "page") ?? 1);
  const pageSize = Math.min(Math.max(1, qNum(req, "page_size") ?? 25), 200);
  const start = (page - 1) * pageSize;
  const pageItems = sorted.slice(start, start + pageSize);
  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));

  return {
    items: pageItems,
    page,
    page_size: pageSize,
    total: sorted.length,
    total_pages: totalPages,
    has_more: page < totalPages,
    totals,
  };
});

route("GET /api/management/pipeline/runs/summary", (req: MockRequest): PipelineCostSummaryResponse => {
  const items = filteredRuns(req);
  const totals = computeTotals(items);
  const bucket = (qStr(req, "bucket") as PipelineCostSummaryResponse["bucket"]) ?? "day";

  const allPhases = items.flatMap((it) => pipelineRunPhasesByPlanId.get(it.plan_id) ?? []);
  const byPhase = groupPhases(allPhases, (p) => p.phase);
  const byStage = groupPhases(allPhases, (p) => p.stage);
  const byModel = groupPhases(allPhases, (p) => p.model);

  const byService: PipelineCostSummaryResponse["by_service"] = {};
  for (const it of items) {
    if (it.service_slug == null) continue;
    const entry = byService[it.service_slug] ?? {
      runs: 0, cost_usd: 0, turns: 0, agent_time_s: 0, idle_time_s: 0,
    };
    entry.runs += 1;
    entry.cost_usd = Number((entry.cost_usd + (it.cost_usd ?? 0)).toFixed(4));
    entry.turns += it.turns ?? 0;
    entry.agent_time_s += it.agent_time_s ?? 0;
    entry.idle_time_s += it.idle_time_s ?? 0;
    byService[it.service_slug] = entry;
  }

  const bucketMs = bucket === "day" ? DAY : bucket === "week" ? DAY * 7 : DAY * 30;
  const byPeriod = new Map<string, { runs: number; cost_usd: number; turns: number; agent_time_s: number }>();
  for (const it of items) {
    if (!it.started_at) continue;
    const bucketStart = Math.floor(Date.parse(it.started_at) / bucketMs) * bucketMs;
    const period = new Date(bucketStart).toISOString().slice(0, 10);
    const entry = byPeriod.get(period) ?? { runs: 0, cost_usd: 0, turns: 0, agent_time_s: 0 };
    entry.runs += 1;
    entry.cost_usd = Number((entry.cost_usd + (it.cost_usd ?? 0)).toFixed(4));
    entry.turns += it.turns ?? 0;
    entry.agent_time_s += it.agent_time_s ?? 0;
    byPeriod.set(period, entry);
  }

  const topRuns = [...items]
    .sort((a, b) => (b.cost_usd ?? 0) - (a.cost_usd ?? 0))
    .slice(0, 5);

  return {
    totals,
    bucket,
    dedupe: qStr(req, "dedupe") !== "false",
    by_service: byService,
    by_phase: byPhase,
    by_stage: byStage,
    by_model: byModel,
    by_period: Array.from(byPeriod.entries())
      .map(([period, entry]) => ({ period, ...entry }))
      .sort((a, b) => a.period.localeCompare(b.period)),
    top_runs: topRuns,
    duplicates: { rows: 0, cost_usd: 0 },
  };
});

route("GET /api/management/pipeline/runs/:planId", (req: MockRequest): PipelineRunDetailResponse => {
  const planId = Number(req.params.planId);
  const run = pipelineRuns.find((r) => r.plan_id === planId);
  if (!run) throw notFound(`No hay corrida de pipeline para el plan #${planId}.`);

  const phases = pipelineRunPhasesByPlanId.get(planId) ?? [];
  const exactStarts = phases.filter((p) => p.exact_start).length;

  return {
    run,
    phases,
    by_phase: groupPhases(phases, (p) => p.phase),
    by_stage: groupPhases(phases, (p) => p.stage),
    by_model: groupPhases(phases, (p) => p.model),
    by_round: groupByRound(phases),
    questions: pipelineRunQuestionsByPlanId.get(planId) ?? [],
    jobs: pipelineRunJobsByPlanId.get(planId) ?? [],
    events: pipelineRunEventsByPlanId.get(planId) ?? [],
    duplicates: { count: 0, cost_usd: 0 },
    timeline_quality: {
      phases: phases.length,
      exact_starts: exactStarts,
      derived_starts: phases.length - exactStarts,
      overlaps: 0,
      exact_ratio: phases.length > 0 ? Number((exactStarts / phases.length).toFixed(2)) : 1,
      note: null,
    },
  };
});
