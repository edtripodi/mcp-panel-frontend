// Pipeline: fix_jobs (auto-fixer de bugs) y las 3 etapas de features
// (triage → design → feature), más los resúmenes agregados por status.
//
// El contrato unificado de filtros está en
// `src/pages/Pipeline/utils/serializePipelineFilters.ts`; los params son los
// mismos para las 4 listas salvo los específicos por etapa (`outcome`,
// `classification`, `awaiting_kind`).

import type {
  DesignJob,
  FeatureJob,
  FixJob,
  PipelineQuestion,
  PipelineStageSummary,
  PlanKind,
  PlanPendingKind,
  PlanPriority,
  PlanStatus,
  TriageJob,
} from "../../api/types";
import { CURRENT_DEV_ID, devById } from "../data/catalog";
import { addPlanEvent, planById } from "../data/plans";
import {
  designJobById,
  designJobs,
  featureJobById,
  featureJobs,
  fixJobById,
  fixJobs,
  triageJobById,
  triageJobs,
} from "../data/pipeline";
import {
  badRequest,
  bStr,
  conflict,
  notFound,
  qBool,
  qList,
  qNum,
  qStr,
  requireStr,
  type MockRequest,
} from "../http";
import { route } from "../router";
import { inRange, pagedWithAlias, paginate } from "./_shared";

/** Campos comunes a los 4 tipos de job, para poder filtrar uniforme. */
interface JobLike {
  plan_id: number;
  service_slug?: string | null;
  status: string;
  plan_kind?: PlanKind | null;
  requested_at?: string | null;
  finished_at?: string | null;
  last_error?: string | null;
}

/** Aplica el set de filtros compartido. Los que hablan del plan asociado
 *  (`plan_status`, `mine_only`, `scope_*`, deadlines…) se resuelven mirando
 *  el plan referenciado por `plan_id`. */
function jobFilter(req: MockRequest) {
  const serviceSlug = qStr(req, "service_slug");
  const status = qStr(req, "status");
  const planKind = qStr(req, "plan_kind") as PlanKind | undefined;
  const planIds = qList(req, "plan_id__in").map(Number).filter(Number.isFinite);
  const scopeType = qStr(req, "scope_type");
  const scopeId = qStr(req, "scope_id");
  const requestedSince = qStr(req, "requested_since");
  const requestedUntil = qStr(req, "requested_until");
  const finishedSince = qStr(req, "finished_since");
  const finishedUntil = qStr(req, "finished_until");
  const authorEmail = qStr(req, "author_email");
  const assigneeEmail = qStr(req, "assignee_email");
  const teamSlugs = qList(req, "team_role_slugs");
  const sprintId = qNum(req, "sprint_id");
  const planStatus = qStr(req, "plan_status") as PlanStatus | undefined;
  const planPriority = qStr(req, "plan_priority") as PlanPriority | undefined;
  const mineOnly = qBool(req, "mine_only") ?? false;
  const onlyTopLevel = qBool(req, "only_top_level") ?? false;
  const parentPlanId = qNum(req, "parent_plan_id");
  const includeSubplans = qBool(req, "include_subplans") ?? false;
  const createdSince = qStr(req, "created_since");
  const createdUntil = qStr(req, "created_until");
  const deadlineSince = qStr(req, "deadline_since");
  const deadlineUntil = qStr(req, "deadline_until");
  const awaitingHuman = qBool(req, "awaiting_human") ?? false;
  const pendingAction = qStr(req, "pending_action") as PlanPendingKind | undefined;
  const lastErrors = qList(req, "last_error");

  return (job: JobLike): boolean => {
    if (serviceSlug && job.service_slug !== serviceSlug) return false;
    if (status && job.status !== status) return false;
    if (planKind && job.plan_kind !== planKind) return false;
    if (planIds.length > 0 && !planIds.includes(job.plan_id)) return false;
    if (!inRange(job.requested_at, requestedSince, requestedUntil)) return false;
    if ((finishedSince || finishedUntil) && !inRange(job.finished_at, finishedSince, finishedUntil)) {
      return false;
    }
    if (lastErrors.length > 0) {
      const err = job.last_error ?? "";
      if (!lastErrors.some((e) => err.includes(e))) return false;
    }

    const plan = planById(job.plan_id);
    if (!plan) {
      // Un job sin plan resuelto sólo sobrevive si no hay filtros de plan.
      return !(
        scopeType || scopeId || planStatus || planPriority || mineOnly ||
        onlyTopLevel || parentPlanId !== undefined || sprintId !== undefined ||
        authorEmail || assigneeEmail || teamSlugs.length > 0 ||
        awaitingHuman || pendingAction || createdSince || createdUntil ||
        deadlineSince || deadlineUntil
      );
    }

    if (scopeType && plan.scope_type !== scopeType) return false;
    if (scopeId && plan.scope_id !== scopeId) return false;
    if (planStatus && plan.status !== planStatus) return false;
    if (planPriority && plan.priority !== planPriority) return false;
    if (mineOnly && plan.assigned_dev_id !== CURRENT_DEV_ID) return false;
    if (onlyTopLevel && !includeSubplans && plan.parent_plan_id !== null) return false;
    if (parentPlanId !== undefined && plan.parent_plan_id !== parentPlanId) return false;
    if (sprintId !== undefined && plan.sprint_id !== sprintId) return false;
    if (teamSlugs.length > 0 && !teamSlugs.includes(plan.assigned_team_role_slug ?? "")) {
      return false;
    }
    if (authorEmail && devById(plan.author_dev_id)?.email !== authorEmail) return false;
    if (assigneeEmail) {
      const dev = plan.assigned_dev_id ? devById(plan.assigned_dev_id) : null;
      if (dev?.email !== assigneeEmail) return false;
    }
    if (awaitingHuman && !plan.pipeline?.awaiting) return false;
    if (pendingAction && plan.pipeline?.pending_kind !== pendingAction) return false;
    if (!inRange(plan.created_at, createdSince, createdUntil)) return false;
    if ((deadlineSince || deadlineUntil) && !inRange(plan.deadline_at, deadlineSince, deadlineUntil)) {
      return false;
    }
    return true;
  };
}

/** Proyección de listado: los jobs no devuelven los campos "sólo detalle". */
function stripDetail<T extends Record<string, unknown>>(job: T, keys: string[]): T {
  const copy = { ...job };
  for (const k of keys) delete copy[k];
  return copy;
}

// ---- Fix jobs ------------------------------------------------------------

route("GET /api/management/fix_jobs/summary", (req: MockRequest) => {
  const matchesFilter = jobFilter(req);
  const subset = fixJobs.filter(matchesFilter);
  const byStatus: Record<string, number> = {};
  for (const j of subset) byStatus[j.status] = (byStatus[j.status] ?? 0) + 1;
  return { total: subset.length, by_status: byStatus };
});

route("GET /api/management/fix_jobs", (req: MockRequest) => {
  const outcome = qStr(req, "outcome");
  const matchesFilter = jobFilter(req);

  const filtered = fixJobs
    .filter((j) => matchesFilter(j) && (!outcome || j.outcome === outcome))
    .map((j) => stripDetail(j as unknown as Record<string, unknown>, [
      "rounds", "phases", "cost_summary",
    ]) as unknown as FixJob);

  const limit = qNum(req, "limit");
  const items = limit ? filtered.slice(0, limit) : filtered;
  return { fix_jobs: items, count: filtered.length };
});

route("GET /api/management/fix_jobs/:id", (req: MockRequest) => {
  const job = fixJobById(Number(req.params.id));
  if (!job) throw notFound(`No existe el fix job #${req.params.id}.`);
  return job;
});

route("GET /api/management/fix_jobs/:id/phases/:phaseId/transcript", (req: MockRequest) => {
  const job = fixJobById(Number(req.params.id));
  if (!job) throw notFound(`No existe el fix job #${req.params.id}.`);
  const phase = (job.phases ?? []).find((p) => p.id === Number(req.params.phaseId));
  if (!phase) throw notFound(`No existe la fase #${req.params.phaseId}.`);
  if (!phase.has_transcript) {
    throw notFound("Esta fase no tiene transcript almacenado.");
  }

  // El BE devuelve una URL presigned de S3. En local se arma el transcript en
  // memoria y se entrega como blob: URL — es un archivo real y descargable.
  const lines = [
    `# Transcript — fase ${phase.phase} (ronda ${phase.round_idx ?? "—"})`,
    "",
    `Modelo: ${phase.model} · turnos: ${phase.num_turns} · duración: ${phase.duration_s}s`,
    "",
    "## Turno 1 — usuario",
    phase.input_md ?? "",
    "",
    "## Turno 2 — asistente",
    phase.result_md ?? "",
    "",
    "_(transcript sintético generado por el modo local)_",
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });

  return {
    url: URL.createObjectURL(blob),
    expires_in_sec: 900,
    phase: phase.phase,
    round_idx: phase.round_idx,
  };
});

// ---- Resumen del pipeline -----------------------------------------------

function stageSummary(jobs: JobLike[]): PipelineStageSummary {
  const byStatus: Record<string, number> = {};
  for (const j of jobs) byStatus[j.status] = (byStatus[j.status] ?? 0) + 1;
  return { total: jobs.length, by_status: byStatus };
}

route("GET /api/management/pipeline/summary", (req: MockRequest) => {
  const matchesFilter = jobFilter(req);
  return {
    triage: stageSummary(triageJobs.filter(matchesFilter)),
    design: stageSummary(designJobs.filter(matchesFilter)),
    feature: stageSummary(featureJobs.filter(matchesFilter)),
  };
});

// ---- Triage jobs ---------------------------------------------------------

route("GET /api/management/triage_jobs", (req: MockRequest) => {
  const classifications = qList(req, "classification");
  const matchesFilter = jobFilter(req);

  const filtered = triageJobs.filter(
    (j) =>
      matchesFilter(j) &&
      (classifications.length === 0 ||
        (j.classification !== null && classifications.includes(j.classification))),
  );

  // El listado NO embebe el plan completo (eso es sólo del detalle).
  const items = filtered.map((j) => stripDetail(
    j as unknown as Record<string, unknown>, ["plan"],
  ) as unknown as TriageJob);

  return pagedWithAlias(paginate(items, req, { defaultSize: 50, maxSize: 500 }), "triage_jobs");
});

route("GET /api/management/triage_jobs/:id", (req: MockRequest) => {
  const job = triageJobById(Number(req.params.id));
  if (!job) throw notFound(`No existe el triage job #${req.params.id}.`);
  const plan = planById(job.plan_id);
  return {
    ...job,
    plan: plan ? { ...plan, children: [] } : null,
  };
});

// ---- Design jobs ---------------------------------------------------------

route("GET /api/management/design_jobs", (req: MockRequest) => {
  const matchesFilter = jobFilter(req);
  const filtered = designJobs.filter(matchesFilter);
  const items = filtered.map((j) => stripDetail(
    j as unknown as Record<string, unknown>,
    ["questions", "questions_md", "design_md", "permissions"],
  ) as unknown as DesignJob);

  return pagedWithAlias(paginate(items, req, { defaultSize: 50, maxSize: 500 }), "design_jobs");
});

route("GET /api/management/design_jobs/:id", (req: MockRequest) => {
  const job = designJobById(Number(req.params.id));
  if (!job) throw notFound(`No existe el design job #${req.params.id}.`);
  return job;
});

route("POST /api/management/design_jobs/:id/answer", (req: MockRequest) => {
  const job = designJobById(Number(req.params.id));
  if (!job) throw notFound(`No existe el design job #${req.params.id}.`);
  if (job.status !== "awaiting_answers") {
    throw conflict("not_awaiting_answers", "El job no está esperando respuestas.");
  }

  const answer = requireStr(req, "answers_md");
  for (const q of job.questions ?? []) {
    if (q.status === "open") {
      q.status = "answered";
      q.answer_md = answer;
      q.answered_at = new Date().toISOString();
      q.answered_by_dev_id = CURRENT_DEV_ID;
    }
  }
  job.status = "running";
  job.rounds += 1;
  job.has_questions = false;
  addPlanEvent(job.plan_id, "design_answered", CURRENT_DEV_ID, { job_id: job.id });

  return { ok: true, job_id: job.id, status: job.status, resumed: true, rounds: job.rounds };
});

route("POST /api/management/design_jobs/:id/approve", (req: MockRequest) => {
  const job = designJobById(Number(req.params.id));
  if (!job) throw notFound(`No existe el design job #${req.params.id}.`);
  if (job.status !== "ready") {
    throw conflict("not_ready", "Sólo se puede aprobar un diseño en estado `ready`.");
  }

  const comment = bStr(req, "comment_md");
  if (comment) {
    // Con comentario NO aprueba: re-encola al designer para ajustar.
    job.status = "running";
    job.rounds += 1;
    addPlanEvent(job.plan_id, "design_feedback", CURRENT_DEV_ID, { comment });
    return { ok: true, job_id: job.id, status: job.status, feature_job_id: null };
  }

  job.status = "approved";
  const featureJob: FeatureJob = {
    id: Math.max(0, ...featureJobs.map((f) => f.id)) + 1,
    plan_id: job.plan_id,
    service_slug: job.service_slug,
    status: "queued",
    rounds: 0,
    has_questions: false,
    plan_title: job.plan_title,
    plan_kind: job.plan_kind,
    feedback_count: 0,
    branch: `auto-feature/${job.plan_id}`,
    result_commit: null,
    design_job_id: job.id,
    requested_at: new Date().toISOString(),
    finished_at: null,
    last_error: null,
    questions: null,
    questions_md: null,
    awaiting_kind: null,
    verdicts: [],
    worker: null,
    permissions: { can_answer: true, can_approve_merge: true, can_requeue: true },
  };
  featureJobs.unshift(featureJob);
  addPlanEvent(job.plan_id, "design_approved", CURRENT_DEV_ID, {
    feature_job_id: featureJob.id,
  });

  return { ok: true, job_id: job.id, status: job.status, feature_job_id: featureJob.id };
});

// ---- Feature jobs --------------------------------------------------------

route("GET /api/management/feature_jobs", (req: MockRequest) => {
  const awaitingKind = qStr(req, "awaiting_kind");
  const matchesFilter = jobFilter(req);

  const filtered = featureJobs.filter(
    (j) => matchesFilter(j) && (!awaitingKind || j.awaiting_kind === awaitingKind),
  );
  const items = filtered.map((j) => stripDetail(
    j as unknown as Record<string, unknown>,
    ["questions", "questions_md", "verdicts", "worker", "permissions"],
  ) as unknown as FeatureJob);

  return pagedWithAlias(paginate(items, req, { defaultSize: 50, maxSize: 500 }), "feature_jobs");
});

route("GET /api/management/feature_jobs/:id", (req: MockRequest) => {
  const job = featureJobById(Number(req.params.id));
  if (!job) throw notFound(`No existe el feature job #${req.params.id}.`);
  return job;
});

route("POST /api/management/feature_jobs/:id/answer", (req: MockRequest) => {
  const job = featureJobById(Number(req.params.id));
  if (!job) throw notFound(`No existe el feature job #${req.params.id}.`);
  if (job.status !== "awaiting_answers") {
    throw conflict("not_awaiting_answers", "El job no está esperando respuestas.");
  }

  const answer = requireStr(req, "answers_md");
  for (const q of job.questions ?? []) {
    if (q.status === "open") {
      q.status = "answered";
      q.answer_md = answer;
      q.answered_at = new Date().toISOString();
      q.answered_by_dev_id = CURRENT_DEV_ID;
    }
  }
  job.status = "implementing";
  job.rounds += 1;
  job.has_questions = false;
  job.awaiting_kind = null;
  job.feedback_count = (job.feedback_count ?? 0) + 1;
  addPlanEvent(job.plan_id, "feature_answered", CURRENT_DEV_ID, { job_id: job.id });

  return { ok: true, job_id: job.id, status: job.status, resumed: true, rounds: job.rounds };
});

route("POST /api/management/feature_jobs/:id/approve_merge", (req: MockRequest) => {
  const job = featureJobById(Number(req.params.id));
  if (!job) throw notFound(`No existe el feature job #${req.params.id}.`);
  if (!["ready_review", "awaiting_merge"].includes(job.status)) {
    throw conflict("not_mergeable", `No se puede mergear un job en estado "${job.status}".`);
  }

  job.status = "merged";
  job.finished_at = new Date().toISOString();
  const plan = planById(job.plan_id);
  if (plan) {
    plan.status = "done";
    plan.updated_at = job.finished_at;
    plan.pipeline = null;
  }
  addPlanEvent(job.plan_id, "feature_merged", CURRENT_DEV_ID, {
    commit_sha: job.result_commit,
  });

  return {
    ok: true,
    job_id: job.id,
    status: job.status,
    commit_sha: job.result_commit,
    plan_status: plan?.status,
  };
});

route("POST /api/management/feature_jobs/:id/requeue", (req: MockRequest) => {
  const job = featureJobById(Number(req.params.id));
  if (!job) throw notFound(`No existe el feature job #${req.params.id}.`);

  job.status = "queued";
  job.rounds = 0;
  job.result_commit = null;
  job.last_error = null;
  job.finished_at = null;
  job.verdicts = [];
  addPlanEvent(job.plan_id, "feature_requeued", CURRENT_DEV_ID, { job_id: job.id });

  return { ok: true, job_id: job.id, status: job.status, fresh_base: "origin/main" };
});

// ---- Preguntas estructuradas (compartidas design + feature) --------------

function findJobQuestions(
  kind: string,
  jobId: number,
): { questions: PipelineQuestion[]; setStatus: (s: string) => void; job: DesignJob | FeatureJob } {
  if (kind === "design_jobs") {
    const job = designJobById(jobId);
    if (!job) throw notFound(`No existe el design job #${jobId}.`);
    return {
      questions: job.questions ?? [],
      setStatus: (s) => {
        job.status = s;
      },
      job,
    };
  }
  const job = featureJobById(jobId);
  if (!job) throw notFound(`No existe el feature job #${jobId}.`);
  return {
    questions: job.questions ?? [],
    setStatus: (s) => {
      job.status = s;
    },
    job,
  };
}

route("POST /api/management/:kind/:id/questions/:qid/answer", (req: MockRequest) => {
  const kind = req.params.kind;
  if (kind !== "design_jobs" && kind !== "feature_jobs") {
    throw notFound(`No hay preguntas para "${kind}".`);
  }
  const { questions, job } = findJobQuestions(kind, Number(req.params.id));
  const question = questions.find((q) => q.id === Number(req.params.qid));
  if (!question) throw notFound(`No existe la pregunta #${req.params.qid}.`);

  question.answer_md = requireStr(req, "answer_md");
  question.status = "answered";
  question.answered_at = new Date().toISOString();
  question.answered_by_dev_id = CURRENT_DEV_ID;

  const allAnswered = questions.every((q) => q.status !== "open");
  return { question, all_answered: allAnswered, job_status: job.status };
});

route("POST /api/management/:kind/:id/questions/resume", (req: MockRequest) => {
  const kind = req.params.kind;
  if (kind !== "design_jobs" && kind !== "feature_jobs") {
    throw notFound(`No hay preguntas para "${kind}".`);
  }
  const { questions, setStatus, job } = findJobQuestions(kind, Number(req.params.id));
  if (job.status !== "awaiting_answers") {
    throw conflict("not_awaiting_answers", "El job ya cambió de estado.");
  }

  const answered = questions.filter((q) => q.status === "answered").length;
  if (answered === 0) {
    throw badRequest("no_answered_questions", "No respondiste ninguna pregunta.");
  }
  // Las que quedaron abiertas se saltean: el worker las re-pregunta.
  let skipped = 0;
  for (const q of questions) {
    if (q.status === "open") {
      q.status = "skipped";
      skipped += 1;
    }
  }

  setStatus(kind === "design_jobs" ? "running" : "implementing");
  return {
    resumed: true,
    job_status: job.status,
    answered_count: answered,
    skipped_count: skipped,
  };
});

// ---- Timeline cross-plan -------------------------------------------------

route("GET /api/management/plan_events", (req: MockRequest) => {
  const planId = qNum(req, "plan_id");
  const kinds = qList(req, "kind");
  const plan = planId !== undefined ? planById(planId) : null;

  const events = plan
    ? (plan.progress ?? []).map((p) => ({
        id: p.id,
        plan_id: plan.id,
        kind: "progress",
        scope_id: plan.scope_id,
        payload: { body_md: p.body_md },
        created_at: p.created_at,
      }))
    : [];

  const filtered = kinds.length > 0
    ? events.filter((e) => kinds.includes(e.kind))
    : events;

  return pagedWithAlias(paginate(filtered, req, { defaultSize: 50 }), "events");
});
