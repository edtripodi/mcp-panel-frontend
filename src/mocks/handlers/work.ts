// Notas, ideas, sprints y audit log.

import type {
  IdeaLite,
  IdeaStatus,
  Note,
  NoteStatus,
  PlanPriority,
  ScopeType,
  SprintEvent,
} from "../../api/types";
import { CURRENT_DEV_ID, devById, fpSlugs } from "../data/catalog";
import { actor, planById, plans } from "../data/plans";
import {
  addAudit,
  auditEntries,
  grants,
  ideaSeq,
  ideas,
  noteSeq,
  notes,
  sprintByRef,
  sprintSeq,
  sprints,
} from "../data/work";
import {
  badRequest,
  bNum,
  bStr,
  conflict,
  notFound,
  qNum,
  qStr,
  requireStr,
  withStatus,
  type MockRequest,
} from "../http";
import { route } from "../router";
import { byDateDesc, matches, paginate } from "./_shared";

// ---- Notas ---------------------------------------------------------------

route("GET /api/management/notes", (req: MockRequest) => {
  const exactId = qNum(req, "id");
  if (exactId !== undefined) {
    const hit = notes.find((n) => n.id === exactId);
    return paginate(hit ? [hit] : [], req);
  }

  const status = qStr(req, "status") as NoteStatus | undefined;
  const targetDevId = qNum(req, "target_dev_id");
  const priority = qStr(req, "priority") as PlanPriority | undefined;
  const q = qStr(req, "q");

  const filtered = notes
    .filter((n) => {
      if (status && n.status !== status) return false;
      if (targetDevId !== undefined && n.target_dev_id !== targetDevId) return false;
      if (priority && n.priority !== priority) return false;
      if (q && !matches(n.body_md, q)) return false;
      return true;
    })
    .slice()
    .sort(byDateDesc((n) => n.created_at));

  return paginate(filtered, req, { defaultSize: 25 });
});

route("POST /api/management/notes", (req: MockRequest) => {
  const body = requireStr(req, "body_md");
  const targetDevId = bNum(req, "target_dev_id") ?? CURRENT_DEV_ID;
  if (!devById(targetDevId)) {
    throw badRequest("dev_not_found", `No existe el dev #${targetDevId}.`);
  }

  const note: Note = {
    id: noteSeq(),
    body_md: body,
    priority: (bStr(req, "priority") as PlanPriority | undefined) ?? null,
    status: "open",
    target_dev_id: targetDevId,
    target_dev: actor(targetDevId),
    author_dev_id: CURRENT_DEV_ID,
    author_dev: actor(CURRENT_DEV_ID),
    remind_at: bStr(req, "remind_at") ?? null,
    is_overdue: false,
    created_at: new Date().toISOString(),
    archived_at: null,
  };
  notes.unshift(note);
  return withStatus(201, note);
});

route("GET /api/management/notes/:id", (req: MockRequest) => {
  const note = notes.find((n) => n.id === Number(req.params.id));
  if (!note) throw notFound(`No existe la nota #${req.params.id}.`);
  return note;
});

route("PATCH /api/management/notes/:id", (req: MockRequest) => {
  const note = notes.find((n) => n.id === Number(req.params.id));
  if (!note) throw notFound(`No existe la nota #${req.params.id}.`);

  // El BE sólo acepta archivar (one-way, sin unarchive).
  const status = bStr(req, "status");
  if (status && status !== "archived") {
    throw badRequest(
      "invalid_status",
      "PATCH sólo acepta `{status: \"archived\"}` — archivar es one-way.",
    );
  }
  if (status === "archived") {
    if (note.status === "archived") {
      throw conflict("already_archived", "La nota ya estaba archivada.");
    }
    note.status = "archived";
    note.archived_at = new Date().toISOString();
    note.is_overdue = false;
  }

  const priority = bStr(req, "priority");
  if (priority !== undefined) note.priority = priority as PlanPriority;
  const remind = bStr(req, "remind_at");
  if (remind !== undefined) note.remind_at = remind;

  return note;
});

route("DELETE /api/management/notes/:id", (req: MockRequest) => {
  const idx = notes.findIndex((n) => n.id === Number(req.params.id));
  if (idx === -1) throw notFound(`No existe la nota #${req.params.id}.`);
  const [removed] = notes.splice(idx, 1);
  return { deleted: true, id: removed.id };
});

// ---- Ideas ---------------------------------------------------------------

function ideaToLite(idea: (typeof ideas)[number]): IdeaLite {
  const { events: _events, features: _features, duplicate_of_id: _dup, ...lite } = idea;
  return lite;
}

route("GET /api/management/ideas/summary_by_status", (req: MockRequest) => {
  const fp = qStr(req, "fe_project_slug");
  const owner = qStr(req, "owner_team_role_slug");
  const subset = ideas.filter(
    (i) =>
      (!fp || i.fe_project_slug === fp) &&
      (!owner || i.owner_team_role_slug === owner),
  );
  const count = (s: IdeaStatus) => subset.filter((i) => i.status === s).length;
  return {
    raw: count("raw"),
    triaging: count("triaging"),
    promoted: count("promoted"),
    discarded: count("discarded"),
    duplicate: count("duplicate"),
    total: subset.length,
  };
});

route("GET /api/management/ideas", (req: MockRequest) => {
  const exactId = qNum(req, "id");
  if (exactId !== undefined) {
    const hit = ideas.find((i) => i.id === exactId);
    return paginate(hit ? [ideaToLite(hit)] : [], req);
  }

  const status = qStr(req, "status") as IdeaStatus | undefined;
  const fp = qStr(req, "fe_project_slug");
  const owner = qStr(req, "owner_team_role_slug");
  const q = qStr(req, "q");

  const filtered = ideas
    .filter((i) => {
      if (status && i.status !== status) return false;
      if (fp && i.fe_project_slug !== fp) return false;
      if (owner && i.owner_team_role_slug !== owner) return false;
      if (q && !(matches(i.title, q) || matches(i.what, q))) return false;
      return true;
    })
    .slice()
    .sort(byDateDesc((i) => i.created_at ?? ""))
    .map(ideaToLite);

  return paginate(filtered, req, { defaultSize: 25 });
});

route("POST /api/management/ideas", (req: MockRequest) => {
  const fpSlug = requireStr(req, "fe_project_slug");
  if (!fpSlugs.includes(fpSlug)) {
    throw badRequest("unknown_fe_project", `No existe el frontend project "${fpSlug}".`);
  }
  const title = requireStr(req, "title");
  const what = requireStr(req, "what");
  const whoAndGoal = requireStr(req, "who_and_goal");
  const clientRef = bStr(req, "client_ref");
  const demand = bStr(req, "demand");
  if (!clientRef && !demand) {
    throw badRequest(
      "missing_provenance",
      "Hay que indicar al menos `client_ref` o `demand`.",
    );
  }

  const now = new Date().toISOString();
  const created = {
    id: ideaSeq(),
    fe_project_slug: fpSlug,
    title,
    status: "raw" as IdeaStatus,
    priority: (bStr(req, "priority") as PlanPriority | undefined) ?? null,
    client_ref: clientRef ?? null,
    demand: demand ?? null,
    owner_team_role_slug: null,
    submitted_by_dev_id: CURRENT_DEV_ID,
    submitted_by: actor(CURRENT_DEV_ID),
    what,
    who_and_goal: whoAndGoal,
    pain_today: bStr(req, "pain_today") ?? null,
    example: bStr(req, "example") ?? null,
    commercial_urgency: bStr(req, "commercial_urgency") ?? null,
    screen_hint: bStr(req, "screen_hint") ?? null,
    created_at: now,
    updated_at: now,
    duplicate_of_id: null,
    events: [
      {
        id: 1,
        kind: "created",
        actor_dev_id: CURRENT_DEV_ID,
        actor: actor(CURRENT_DEV_ID),
        payload_json: { title },
        created_at: now,
      },
    ],
    features: [],
  };
  ideas.unshift(created);
  return withStatus(201, created);
});

route("GET /api/management/ideas/:id", (req: MockRequest) => {
  const idea = ideas.find((i) => i.id === Number(req.params.id));
  if (!idea) throw notFound(`No existe la idea #${req.params.id}.`);
  return idea;
});

route("PATCH /api/management/ideas/:id", (req: MockRequest) => {
  const idea = ideas.find((i) => i.id === Number(req.params.id));
  if (!idea) throw notFound(`No existe la idea #${req.params.id}.`);
  if (!["raw", "triaging"].includes(idea.status)) {
    throw conflict(
      "not_editable",
      `Una idea en estado "${idea.status}" ya no se puede editar.`,
    );
  }

  const editable = [
    "title", "what", "who_and_goal", "pain_today", "example",
    "commercial_urgency", "screen_hint", "client_ref", "demand", "priority",
  ] as const;
  for (const key of editable) {
    const value = req.body[key];
    if (typeof value === "string") {
      (idea as unknown as Record<string, unknown>)[key] = value;
    }
  }
  idea.updated_at = new Date().toISOString();
  idea.events.push({
    id: idea.events.length + 1,
    kind: "updated",
    actor_dev_id: CURRENT_DEV_ID,
    actor: actor(CURRENT_DEV_ID),
    payload_json: null,
    created_at: idea.updated_at,
  });
  return idea;
});

route("POST /api/management/ideas/:id/promote", (req: MockRequest) => {
  const idea = ideas.find((i) => i.id === Number(req.params.id));
  if (!idea) throw notFound(`No existe la idea #${req.params.id}.`);
  if (idea.status === "promoted") {
    throw conflict("already_promoted", "La idea ya fue promovida.");
  }

  const features = Array.isArray(req.body.features)
    ? (req.body.features as Array<Record<string, unknown>>)
    : [];
  if (features.length === 0) {
    throw badRequest("missing_features", "Hay que mandar al menos una feature.");
  }

  const now = new Date().toISOString();
  idea.status = "promoted";
  idea.updated_at = now;
  idea.features = features.map((f, idx) => ({
    id: 9000 + idea.id * 10 + idx,
    scope_type: (f.scope_type as ScopeType) ?? "service",
    scope_id: String(f.scope_id ?? ""),
    title: String(f.title ?? ""),
    status: "open",
    acceptance_criteria: Array.isArray(f.acceptance_criteria)
      ? (f.acceptance_criteria as string[])
      : [],
    depends_on: Array.isArray(f.depends_on) ? (f.depends_on as number[]) : null,
  }));
  idea.events.push({
    id: idea.events.length + 1,
    kind: "promoted",
    actor_dev_id: CURRENT_DEV_ID,
    actor: actor(CURRENT_DEV_ID),
    payload_json: { features: idea.features.length },
    created_at: now,
  });

  return { promoted: true, idea_id: idea.id, features: idea.features };
});

route("POST /api/management/ideas/:id/discard", (req: MockRequest) => {
  const idea = ideas.find((i) => i.id === Number(req.params.id));
  if (!idea) throw notFound(`No existe la idea #${req.params.id}.`);
  const reason = requireStr(req, "reason");

  const now = new Date().toISOString();
  idea.status = "discarded";
  idea.updated_at = now;
  idea.events.push({
    id: idea.events.length + 1,
    kind: "discarded",
    actor_dev_id: CURRENT_DEV_ID,
    actor: actor(CURRENT_DEV_ID),
    payload_json: { reason },
    created_at: now,
  });
  return idea;
});

route("POST /api/management/ideas/:id/duplicate", (req: MockRequest) => {
  const idea = ideas.find((i) => i.id === Number(req.params.id));
  if (!idea) throw notFound(`No existe la idea #${req.params.id}.`);

  const canonicalId = bNum(req, "duplicate_of_id");
  if (canonicalId === undefined) throw badRequest("missing_field", "Falta `duplicate_of_id`.");
  if (canonicalId === idea.id) {
    throw badRequest("self_duplicate", "Una idea no puede ser duplicado de sí misma.");
  }
  if (!ideas.some((i) => i.id === canonicalId)) {
    throw notFound(`No existe la idea canónica #${canonicalId}.`);
  }

  const now = new Date().toISOString();
  idea.status = "duplicate";
  idea.duplicate_of_id = canonicalId;
  idea.updated_at = now;
  idea.events.push({
    id: idea.events.length + 1,
    kind: "marked_duplicate",
    actor_dev_id: CURRENT_DEV_ID,
    actor: actor(CURRENT_DEV_ID),
    payload_json: { duplicate_of_id: canonicalId },
    created_at: now,
  });
  return idea;
});

// ---- Sprints -------------------------------------------------------------

function sprintLite(s: (typeof sprints)[number]) {
  const { plan_ids: _planIds, ...rest } = s;
  return rest;
}

route("GET /api/management/sprints/mine", () =>
  sprints
    .filter((s) => s.status === "active" || s.owner_dev_id === CURRENT_DEV_ID)
    .map(sprintLite),
);

route("GET /api/management/sprints", (req: MockRequest) => {
  const status = qStr(req, "status");
  const scopeType = qStr(req, "scope_type");
  const scopeId = qStr(req, "scope_id");
  const q = qStr(req, "q");

  const filtered = sprints
    .filter((s) => {
      if (status && s.status !== status) return false;
      if (scopeType && s.scope_type !== scopeType) return false;
      if (scopeId && s.scope_id !== scopeId) return false;
      if (q && !(matches(s.title, q) || matches(s.slug, q))) return false;
      return true;
    })
    .map(sprintLite)
    .sort(byDateDesc((s) => s.starts_at));

  return filtered;
});

route("POST /api/management/sprints", (req: MockRequest) => {
  const slug = requireStr(req, "slug");
  if (sprints.some((s) => s.slug === slug)) {
    throw conflict("sprint_exists", `Ya existe un sprint con el slug "${slug}".`);
  }
  const now = new Date().toISOString();
  const created = {
    id: sprintSeq(),
    slug,
    title: bStr(req, "title") ?? slug,
    goal_md: bStr(req, "goal_md") ?? "",
    parent_sprint_id: bNum(req, "parent_sprint_id") ?? null,
    owner_dev_id: CURRENT_DEV_ID,
    owner: actor(CURRENT_DEV_ID),
    owner_team_role_slug: bStr(req, "owner_team_role_slug") ?? "",
    scope_type: bStr(req, "scope_type") ?? "global",
    scope_id: bStr(req, "scope_id") ?? "*",
    starts_at: bStr(req, "starts_at") ?? now,
    ends_at: bStr(req, "ends_at") ?? now,
    status: "active" as const,
    allow_direct_plan_link: req.body.allow_direct_plan_link === true,
    closed_reason_md: null,
    created_at: now,
    closed_at: null,
    plan_ids: [],
  };
  sprints.unshift(created);
  return withStatus(201, sprintLite(created));
});

route("GET /api/management/sprints/:ref", (req: MockRequest) => {
  const sprint = sprintByRef(req.params.ref);
  if (!sprint) throw notFound(`No existe el sprint "${req.params.ref}".`);
  return {
    ...sprintLite(sprint),
    plans: sprint.plan_ids
      .map((id) => planById(id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p))
      .map(({ body_md: _b, children: _c, progress: _p, ...lite }) => lite),
  };
});

route("PATCH /api/management/sprints/:ref", (req: MockRequest) => {
  const sprint = sprintByRef(req.params.ref);
  if (!sprint) throw notFound(`No existe el sprint "${req.params.ref}".`);

  const title = bStr(req, "title");
  if (title) sprint.title = title;
  const goal = bStr(req, "goal_md");
  if (goal !== undefined) sprint.goal_md = goal;
  const startsAt = bStr(req, "starts_at");
  if (startsAt) sprint.starts_at = startsAt;
  const endsAt = bStr(req, "ends_at");
  if (endsAt) sprint.ends_at = endsAt;
  if (typeof req.body.allow_direct_plan_link === "boolean") {
    sprint.allow_direct_plan_link = req.body.allow_direct_plan_link;
  }
  return sprintLite(sprint);
});

route("GET /api/management/sprints/:ref/events", (req: MockRequest): SprintEvent[] => {
  const sprint = sprintByRef(req.params.ref);
  if (!sprint) throw notFound(`No existe el sprint "${req.params.ref}".`);

  const events: SprintEvent[] = [
    {
      id: 1,
      actor: sprint.owner,
      kind: "created",
      payload_json: { slug: sprint.slug },
      created_at: sprint.created_at,
    },
    ...sprint.plan_ids.slice(0, 6).map((planId, i) => ({
      id: i + 2,
      actor: actor(CURRENT_DEV_ID),
      kind: "plan_linked",
      payload_json: { plan_id: planId },
      created_at: sprint.starts_at,
    })),
  ];
  if (sprint.closed_at) {
    events.push({
      id: 100,
      actor: sprint.owner,
      kind: sprint.status === "cancelled" ? "cancelled" : "closed",
      payload_json: { reason: sprint.closed_reason_md },
      created_at: sprint.closed_at,
    });
  }
  return events.sort(byDateDesc((e) => e.created_at));
});

/** `close` y `cancel` comparten endpoint: `POST /sprints/{ref}/{action}`. */
route("POST /api/management/sprints/:ref/:action", (req: MockRequest) => {
  const sprint = sprintByRef(req.params.ref);
  if (!sprint) throw notFound(`No existe el sprint "${req.params.ref}".`);

  const action = req.params.action;
  if (action !== "close" && action !== "cancel") {
    throw badRequest("unknown_action", `Acción "${action}" no soportada.`);
  }
  if (sprint.status !== "active") {
    throw conflict("not_active", "El sprint ya no está activo.");
  }

  sprint.status = action === "close" ? "closed" : "cancelled";
  sprint.closed_at = new Date().toISOString();
  sprint.closed_reason_md = bStr(req, "reason_md") ?? bStr(req, "closed_reason_md") ?? null;

  return sprintLite(sprint);
});

// ---- Audit log -----------------------------------------------------------

route("GET /api/management/audit", (req: MockRequest) => {
  const actorId = qNum(req, "actor_id");
  const action = qStr(req, "action");
  const targetType = qStr(req, "target_type");
  const targetId = qStr(req, "target_id");

  const filtered = auditEntries.filter((e) => {
    if (actorId !== undefined && e.actor?.id !== actorId) return false;
    if (action && e.action !== action) return false;
    if (targetType && e.target_type !== targetType) return false;
    if (targetId && e.target_id !== targetId) return false;
    return true;
  });

  return paginate(filtered, req, { defaultSize: 25 });
});

export { addAudit, grants, plans };
