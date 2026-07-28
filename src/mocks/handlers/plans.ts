// Plans / bugs / feature requests / directivas / tasks.
//
// El contrato de filtros está documentado en
// `src/pages/Plans/utils/serializeFilters.ts` — este handler lo implementa
// completo (incluido el atajo `?id=`, que sobrescribe el resto de los
// filtros, y los CSV de `kind_in` / `team_role_slugs`).

import type {
  PlanCommitsByDev,
  PlanCommitsResponse,
  PlanKind,
  PlanKindSummaryEntry,
  PlanLite,
  PlanPendingKind,
  PlanPriority,
  PlanScopeSummaryRow,
  PlanStatus,
} from "../../api/types";
import { CURRENT_DEV_ID, devById, humanDevIds } from "../data/catalog";
import {
  actor,
  addPlanEvent,
  childrenOf,
  isTerminal,
  planById,
  planEvents,
  planProgress,
  planSeq,
  plans,
  toLite,
} from "../data/plans";
import {
  designJobs,
  featureJobs,
  fixJobSeq,
  fixJobs,
  triageJobs,
} from "../data/pipeline";
import { sprintByRef, sprints } from "../data/work";
import {
  badRequest,
  bNum,
  bStr,
  conflict,
  notFound,
  qBool,
  qList,
  qNum,
  qStr,
  requireStr,
  withStatus,
  type MockRequest,
} from "../http";
import { route } from "../router";
import { byDateDesc, inRange, matches, paginate } from "./_shared";

const FINALIZED: PlanStatus[] = ["done", "fixed", "cancelled", "answered"];

// ---- Filtrado ------------------------------------------------------------

function applyFilters(req: MockRequest): typeof plans {
  // `?id=` es un salto directo: el BE ignora el resto de los filtros.
  const exactId = qNum(req, "id");
  if (exactId !== undefined) {
    const hit = plans.find((p) => p.id === exactId);
    return hit ? [hit] : [];
  }

  const status = qStr(req, "status") as PlanStatus | undefined;
  const kinds = qList(req, "kind_in") as PlanKind[];
  const priority = qStr(req, "priority") as PlanPriority | undefined;
  const teamSlugs = qList(req, "team_role_slugs");
  const scopeType = qStr(req, "scope_type");
  const scopeId = qStr(req, "scope_id");
  const assigneeEmail = qStr(req, "assignee_email");
  const authorEmail = qStr(req, "author_email");
  const mineOnly = qBool(req, "mine_only") ?? false;
  const onlyTopLevel = qBool(req, "only_top_level") ?? false;
  const sprintId = qNum(req, "sprint_id");
  const parentPlanId = qNum(req, "parent_plan_id");
  const includeSubplans = qBool(req, "include_subplans") ?? false;
  const awaitingHuman = qBool(req, "awaiting_human") ?? false;
  const pendingAction = qStr(req, "pending_action") as PlanPendingKind | undefined;
  const q = qStr(req, "q");

  const createdSince = qStr(req, "created_since");
  const createdUntil = qStr(req, "created_until");
  const deadlineSince = qStr(req, "deadline_since");
  const deadlineUntil = qStr(req, "deadline_until");

  return plans.filter((p) => {
    if (status && p.status !== status) return false;
    if (kinds.length > 0 && !kinds.includes(p.kind)) return false;
    if (priority && p.priority !== priority) return false;
    if (teamSlugs.length > 0 && !teamSlugs.includes(p.assigned_team_role_slug ?? "")) {
      return false;
    }
    if (scopeType && p.scope_type !== scopeType) return false;
    if (scopeId && p.scope_id !== scopeId) return false;

    if (assigneeEmail) {
      const dev = p.assigned_dev_id ? devById(p.assigned_dev_id) : null;
      if (dev?.email !== assigneeEmail) return false;
    }
    if (authorEmail) {
      const dev = devById(p.author_dev_id);
      if (dev?.email !== authorEmail) return false;
    }
    if (mineOnly && p.assigned_dev_id !== CURRENT_DEV_ID) return false;

    // `only_top_level` esconde los subplanes salvo que se pidan explícitamente.
    if (onlyTopLevel && !includeSubplans && p.parent_plan_id !== null) return false;
    if (parentPlanId !== undefined && p.parent_plan_id !== parentPlanId) return false;
    if (sprintId !== undefined && p.sprint_id !== sprintId) return false;

    if (awaitingHuman && !p.pipeline?.awaiting) return false;
    if (pendingAction && p.pipeline?.pending_kind !== pendingAction) return false;

    if (!inRange(p.created_at, createdSince, createdUntil)) return false;
    if ((deadlineSince || deadlineUntil) && !inRange(p.deadline_at, deadlineSince, deadlineUntil)) {
      return false;
    }

    if (q && !matches(p.title, q)) return false;
    return true;
  });
}

route("GET /api/management/plans", (req: MockRequest) => {
  const filtered = applyFilters(req)
    .slice()
    .sort((a, b) => {
      const cmp = b.created_at.localeCompare(a.created_at);
      return cmp !== 0 ? cmp : b.id - a.id;
    });

  const paged = paginate(filtered, req, { defaultSize: 50, maxSize: 200 });
  return {
    ...paged,
    items: paged.items.map(toLite) as PlanLite[],
  };
});

// ---- Resúmenes agregados -------------------------------------------------
// Van ANTES de `/:id` porque el router respeta el orden de registro.

route("GET /api/management/plans/summary_by_scope", (req: MockRequest) => {
  const filtered = applyFilters(req);
  const byScope = new Map<string, PlanScopeSummaryRow>();

  for (const p of filtered) {
    const key = `${p.scope_type}:${p.scope_id}`;
    let row = byScope.get(key);
    if (!row) {
      row = {
        scope_type: p.scope_type,
        scope_id: p.scope_id,
        total: 0,
        by_priority: { low: 0, med: 0, high: 0, critical: 0 },
        no_priority: 0,
        open: 0,
        finalized: 0,
        awaiting_human: 0,
        awaiting_by_kind: { question: 0, approval: 0, attention: 0 },
      };
      byScope.set(key, row);
    }
    row.total += 1;
    if (p.priority) row.by_priority[p.priority] += 1;
    else row.no_priority += 1;
    if (isTerminal(p.status)) row.finalized += 1;
    else row.open += 1;
    if (p.pipeline?.awaiting) {
      row.awaiting_human = (row.awaiting_human ?? 0) + 1;
      const kind = p.pipeline.pending_kind;
      if (kind && row.awaiting_by_kind) row.awaiting_by_kind[kind] += 1;
    }
  }

  const results = [...byScope.values()].sort((a, b) => b.total - a.total);
  return { results, total: filtered.length };
});

route("GET /api/management/plans/summary_by_kind", (req: MockRequest) => {
  const filtered = applyFilters(req);
  const kinds: PlanKind[] = ["directive", "plan", "task", "bug", "feature_request"];

  const results: PlanKindSummaryEntry[] = kinds.map((kind) => {
    const subset = filtered.filter((p) => p.kind === kind);
    return {
      kind,
      total: subset.length,
      open: subset.filter((p) => !isTerminal(p.status)).length,
      finalized: subset.filter((p) => isTerminal(p.status)).length,
      awaiting_human: subset.filter((p) => p.pipeline?.awaiting).length,
    };
  });

  return { results, total: filtered.length };
});

// ---- Detalle -------------------------------------------------------------

route("GET /api/management/plans/:id", (req: MockRequest) => {
  const id = Number(req.params.id);
  const plan = planById(id);
  if (!plan) throw notFound(`No existe el plan #${id}.`);

  // El detalle registra la visita, igual que el BE real.
  addPlanEvent(id, "viewed", CURRENT_DEV_ID);

  return {
    ...plan,
    children: childrenOf(id).map(toLite),
    progress: planProgress.get(id) ?? [],
  };
});

route("GET /api/management/plans/:id/events", (req: MockRequest) => {
  const id = Number(req.params.id);
  if (!planById(id)) throw notFound(`No existe el plan #${id}.`);
  const events = (planEvents.get(id) ?? [])
    .slice()
    .sort((a, b) => a.created_at.localeCompare(b.created_at));

  // El endpoint devuelve array plano; `normalizePaged` lo absorbe.
  return events;
});

route("GET /api/management/plans/:id/commits", (req: MockRequest): PlanCommitsResponse => {
  const id = Number(req.params.id);
  const plan = planById(id);
  if (!plan) throw notFound(`No existe el plan #${id}.`);

  const entries = (planProgress.get(id) ?? []).filter((p) => p.git_head_sha);
  const byDev = new Map<number, PlanCommitsByDev>();

  for (const e of entries) {
    const dev = devById(e.author_dev_id);
    let row = byDev.get(e.author_dev_id);
    if (!row) {
      row = {
        dev_id: e.author_dev_id,
        email: dev?.email ?? `dev${e.author_dev_id}@example.test`,
        name: dev?.name ?? `Dev #${e.author_dev_id}`,
        commits_count: 0,
        commits: [],
      };
      byDev.set(e.author_dev_id, row);
    }
    const existing = row.commits.find((c) => c.sha === e.git_head_sha);
    if (existing) {
      existing.progress_entries += 1;
      existing.last_seen_at = e.created_at;
    } else {
      row.commits.push({
        sha: e.git_head_sha!,
        branch: e.git_branch,
        first_seen_at: e.created_at,
        last_seen_at: e.created_at,
        progress_entries: 1,
      });
      row.commits_count += 1;
    }
  }

  const rows = [...byDev.values()];
  return {
    plan_id: id,
    plan_title: plan.title,
    scope_type: plan.scope_type,
    scope_id: plan.scope_id,
    totals: {
      unique_commits: rows.reduce((a, r) => a + r.commits.length, 0),
      progress_entries_with_sha: entries.length,
      devs: rows.length,
    },
    by_dev: rows,
    source: "progress_entry",
  };
});

route("GET /api/management/plans/:id/feature-flow", (req: MockRequest) => {
  const id = Number(req.params.id);
  const plan = planById(id);
  if (!plan) throw notFound(`No existe el plan #${id}.`);

  const design = designJobs.find((d) => d.plan_id === id) ?? null;
  const feature = featureJobs.find((f) => f.plan_id === id) ?? null;
  const triage = triageJobs.find((t) => t.plan_id === id) ?? null;

  const events = (planEvents.get(id) ?? []).map((e) => ({
    id: e.id,
    plan_id: id,
    kind: e.kind,
    scope_id: plan.scope_id,
    payload: e.payload_json,
    created_at: e.created_at,
  }));

  return {
    plan_id: id,
    feasibility: triage?.classification
      ? { verdict: triage.classification, detail: triage.classification_detail }
      : null,
    design_job: design,
    feature_job: feature,
    events,
  };
});

// ---- Mutations -----------------------------------------------------------

route("POST /api/management/plans/:id/claim", (req: MockRequest) => {
  const id = Number(req.params.id);
  const plan = planById(id);
  if (!plan) throw notFound(`No existe el plan #${id}.`);

  const email = bStr(req, "dev_email");
  const target = email
    ? devById(humanDevIds.find((d) => devById(d)?.email === email) ?? -1)
    : devById(CURRENT_DEV_ID);
  if (!target) throw badRequest("unknown_dev", `No hay un dev con el email ${email}.`);

  plan.assigned_dev_id = target.id;
  plan.assignee = actor(target.id);
  plan.assigned_team_role_slug = null;
  plan.updated_at = new Date().toISOString();
  addPlanEvent(id, "claimed", CURRENT_DEV_ID, { dev_email: target.email }, target.id);

  return toLite(plan);
});

route("POST /api/management/plans/:id/reclassify", (req: MockRequest) => {
  const id = Number(req.params.id);
  const plan = planById(id);
  if (!plan) throw notFound(`No existe el plan #${id}.`);

  const newKind = requireStr(req, "new_kind") as PlanKind;
  const validKinds: PlanKind[] = ["directive", "plan", "task", "bug", "feature_request"];
  if (!validKinds.includes(newKind)) {
    throw badRequest("invalid_kind", `"${newKind}" no es un kind válido.`);
  }
  if (newKind === plan.kind) {
    throw conflict("same_kind", "El plan ya tiene ese tipo.");
  }

  const fromKind = plan.kind;
  plan.kind = newKind;
  plan.updated_at = new Date().toISOString();
  plan.reclassified = true;
  plan.original_kind = plan.original_kind ?? fromKind;
  plan.last_reclassify = {
    at: plan.updated_at,
    from_kind: fromKind,
    to_kind: newKind,
    actor_dev_id: CURRENT_DEV_ID,
    actor_kind: "human",
  };
  addPlanEvent(id, "reclassified", CURRENT_DEV_ID, {
    from_kind: fromKind,
    to_kind: newKind,
  });

  // Reclasificar a `bug` encola una corrida del auto-fixer.
  let queued = false;
  if (newKind === "bug") {
    queued = true;
    fixJobs.unshift({
      id: fixJobSeq(),
      plan_id: id,
      plan_status: plan.status,
      outcome: null,
      service_slug: plan.scope_type === "service" ? plan.scope_id : "billing_api",
      status: "queued",
      result_branch: null,
      result_commit: null,
      diff_stat: null,
      picked_at: null,
      finished_at: null,
      rounds: [],
      phases: [],
      cost_summary: null,
      last_error: null,
    });
  }

  return { id, kind: plan.kind, status: plan.status, fix_job_queued: queued };
});

route("POST /api/management/plans/:id/sprint", (req: MockRequest) => {
  const id = Number(req.params.id);
  const plan = planById(id);
  if (!plan) throw notFound(`No existe el plan #${id}.`);

  const sprintId = bNum(req, "sprint_id");
  if (sprintId === undefined) throw badRequest("missing_field", "Falta `sprint_id`.");
  const sprint = sprints.find((s) => s.id === sprintId);
  if (!sprint) throw notFound(`No existe el sprint #${sprintId}.`);
  if (sprint.status !== "active") {
    throw conflict("sprint_not_active", "Sólo se pueden linkear plans a sprints activos.");
  }

  plan.sprint_id = sprintId;
  plan.updated_at = new Date().toISOString();
  if (!sprint.plan_ids.includes(id)) sprint.plan_ids.push(id);
  addPlanEvent(id, "sprint_linked", CURRENT_DEV_ID, { sprint_id: sprintId });

  return { linked: true, plan_id: id, sprint_id: sprintId };
});

route("DELETE /api/management/plans/:id/sprint", (req: MockRequest) => {
  const id = Number(req.params.id);
  const plan = planById(id);
  if (!plan) throw notFound(`No existe el plan #${id}.`);

  const previous = plan.sprint_id ?? null;
  plan.sprint_id = null;
  plan.updated_at = new Date().toISOString();
  if (previous) {
    const sprint = sprints.find((s) => s.id === previous);
    if (sprint) sprint.plan_ids = sprint.plan_ids.filter((p) => p !== id);
  }
  addPlanEvent(id, "sprint_unlinked", CURRENT_DEV_ID, { sprint_id: previous });

  return { unlinked: true, plan_id: id, sprint_id: previous };
});

route("POST /api/management/feature-requests", (req: MockRequest) => {
  const title = requireStr(req, "title");
  const scopeType = requireStr(req, "scope_type");
  const scopeId = requireStr(req, "scope_id");
  const bodyMd = bStr(req, "body_md") ?? bStr(req, "problem_value") ?? "";
  const priority = bStr(req, "priority") as PlanPriority | undefined;

  const now = new Date().toISOString();
  const created = {
    id: planSeq(),
    kind: "feature_request" as PlanKind,
    scope_type: scopeType as PlanLite["scope_type"],
    scope_id: scopeId,
    title,
    status: "open" as PlanStatus,
    priority: priority ?? null,
    deadline_at: bStr(req, "deadline_at") ?? null,
    author_dev_id: CURRENT_DEV_ID,
    author: actor(CURRENT_DEV_ID),
    assigned_dev_id: null,
    assignee: null,
    assigned_team_role_slug: bStr(req, "team_role_slug") ?? null,
    git_branch: null,
    parent_plan_id: bNum(req, "parent_plan_id") ?? null,
    sprint_id: bNum(req, "sprint_id") ?? null,
    created_at: now,
    updated_at: now,
    body_md: bodyMd,
    body_preview: bodyMd.slice(0, 200),
    children: [],
    progress: [],
    pipeline: null,
  };

  plans.unshift(created);
  planEvents.set(created.id, []);
  planProgress.set(created.id, []);
  addPlanEvent(created.id, "created", CURRENT_DEV_ID, { kind: "feature_request", title });

  return withStatus(201, toLite(created));
});

route("POST /api/management/autofix/plans/:id/requeue", (req: MockRequest) => {
  const id = Number(req.params.id);
  const plan = planById(id);
  if (!plan) throw notFound(`No existe el plan #${id}.`);

  const triage = triageJobs.find((t) => t.plan_id === id);
  // Si el triage falló se re-encola ahí; si no, se re-encola el fix.
  if (triage?.status === "failed") {
    triage.status = "queued";
    triage.attempts = 0;
    triage.last_error = null;
    plan.status = "triaging";
    addPlanEvent(id, "reopened", CURRENT_DEV_ID, { reason: "triage_requeued" });
    return { plan_id: id, action: "triage_requeued", triage_job: triage.id };
  }

  const fromStatus = plan.status;
  plan.status = "open";
  plan.updated_at = new Date().toISOString();
  addPlanEvent(id, "reopened", CURRENT_DEV_ID, { from_status: fromStatus });

  fixJobs.unshift({
    id: fixJobSeq(),
    plan_id: id,
    plan_status: plan.status,
    outcome: null,
    service_slug: plan.scope_type === "service" ? plan.scope_id : "billing_api",
    status: "queued",
    result_branch: null,
    result_commit: null,
    diff_stat: null,
    picked_at: null,
    finished_at: null,
    rounds: [],
    phases: [],
    cost_summary: null,
    last_error: null,
  });

  return { plan_id: id, action: "fix_requeued", from_status: fromStatus, enqueued: true };
});

// ---- Export XLSX de progress logs ---------------------------------------
//
// El BE devuelve una URL presigned a S3. En local no hay S3: se arma el CSV
// en memoria y se devuelve un `blob:` URL, que el `<a download>` de la UI
// consume igual. Es un archivo real y descargable.

route("POST /api/management/reports/progress-logs", () => {
  const rows: string[] = ["plan_id,kind,scope,title,autor,fecha,visibilidad,cuerpo"];
  for (const plan of plans) {
    for (const entry of planProgress.get(plan.id) ?? []) {
      const dev = devById(entry.author_dev_id);
      const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
      rows.push(
        [
          plan.id,
          plan.kind,
          cell(`${plan.scope_type}:${plan.scope_id}`),
          cell(plan.title),
          cell(dev?.email ?? String(entry.author_dev_id)),
          entry.created_at,
          entry.visibility,
          cell(entry.body_md),
        ].join(","),
      );
    }
  }

  const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  return { url, rows: rows.length - 1, expires_in: 900 };
});

export { FINALIZED };
