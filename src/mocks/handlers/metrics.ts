// Métricas, consumo de LLM, heatmap de actividad y TimeWatch.
//
// Todos los agregados se calculan en vivo sobre el dataset (no hay tablas
// pre-computadas), así que reflejan las mutations que hizo el usuario durante
// la sesión.

import type {
  ActivityHeatmapCell,
  ActivityHeatmapDevBreakdown,
  DevMetrics,
  LlmUsageGlobal,
  PlanTimeAggregate,
  TeamMetrics,
  TimesheetDayEntry,
  TimeWatchConfig,
  TimeWatchScopeOverride,
  TimeWatchVisibility,
} from "../../api/types";
import { CURRENT_DEV_ID, devById, devs, memberships, teams } from "../data/catalog";
import { llmUsage, sessionsByDayOffset, timeConfig, todaySessions } from "../data/misc";
import { actor, allPlanEvents, allProgress, isTerminal, planById, plans } from "../data/plans";
import { notFound, qStr, type MockRequest } from "../http";
import { route } from "../router";

const TZ = "America/Argentina/Buenos_Aires";

// ---- Métricas por dev / team --------------------------------------------

route("GET /api/management/metrics/devs/:id", (req: MockRequest): DevMetrics => {
  const devId = Number(req.params.id);
  const dev = devById(devId);
  if (!dev) throw notFound(`No existe el dev #${devId}.`);

  const assigned = plans.filter(
    (p) => p.assigned_dev_id === devId && !isTerminal(p.status),
  );
  const now = Date.now();

  // "Claimed sin arrancar": tiene evento `claimed` del dev pero ningún
  // `started_work` posterior del mismo dev.
  const claimedUnstarted = plans.filter((p) => {
    if (p.kind !== "bug") return false;
    const events = allPlanEvents().filter((e) => e.plan.id === p.id);
    const claimed = events.some((e) => e.kind === "claimed" && e.actor_dev_id === devId);
    const started = events.some((e) => e.kind === "started_work" && e.actor_dev_id === devId);
    return claimed && !started;
  }).length;

  // Bugs de los teams del dev que todavía nadie tomó.
  const myTeamSlugs = memberships
    .filter((m) => m.dev.id === devId)
    .map((m) => m.team_role.slug);
  const unreadTeam = plans.filter(
    (p) =>
      p.kind === "bug" &&
      !isTerminal(p.status) &&
      p.assigned_dev_id === null &&
      myTeamSlugs.includes(p.assigned_team_role_slug ?? ""),
  ).length;

  return {
    dev: actor(devId),
    assigned_now: assigned.length,
    in_progress: assigned.filter((p) => p.status === "in_progress").length,
    overdue: assigned.filter(
      (p) => p.deadline_at !== null && Date.parse(p.deadline_at) < now,
    ).length,
    claimed_unstarted: claimedUnstarted,
    unread_team: unreadTeam,
  };
});

route("GET /api/management/metrics/teams/:slug", (req: MockRequest): TeamMetrics => {
  const slug = req.params.slug;
  const team = teams.find((t) => t.slug === slug);
  if (!team) throw notFound(`No existe el team "${slug}".`);

  const teamBugs = plans.filter(
    (p) => p.kind === "bug" && p.assigned_team_role_slug === slug,
  );
  const now = Date.now();

  // Tiempos promedio derivados de los eventos reales del dataset.
  let claimSamples = 0;
  let claimTotal = 0;
  let fixSamples = 0;
  let fixTotal = 0;

  for (const bug of plans.filter((p) => p.kind === "bug")) {
    const events = allPlanEvents()
      .filter((e) => e.plan.id === bug.id)
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
    const created = events.find((e) => e.kind === "created");
    const claimed = events.find((e) => e.kind === "claimed" || e.kind === "assigned");
    const fixed = events.find((e) => e.kind === "fixed");

    if (created && claimed) {
      claimTotal += (Date.parse(claimed.created_at) - Date.parse(created.created_at)) / 1000;
      claimSamples += 1;
    }
    if (claimed && fixed) {
      fixTotal += (Date.parse(fixed.created_at) - Date.parse(claimed.created_at)) / 1000;
      fixSamples += 1;
    }
  }

  return {
    team_role_slug: slug,
    team_role_name: team.name,
    member_count: memberships.filter((m) => m.team_role.slug === slug).length,
    bugs_open: teamBugs.filter((p) => !isTerminal(p.status)).length,
    bugs_in_progress: teamBugs.filter((p) => p.status === "in_progress").length,
    bugs_overdue: teamBugs.filter(
      (p) => !isTerminal(p.status) && p.deadline_at !== null && Date.parse(p.deadline_at) < now,
    ).length,
    avg_time_to_claim_sec: claimSamples > 0 ? Math.round(claimTotal / claimSamples) : null,
    avg_time_to_fix_sec: fixSamples > 0 ? Math.round(fixTotal / fixSamples) : null,
    samples_claim: claimSamples,
    samples_fix: fixSamples,
  };
});

// ---- LLM -----------------------------------------------------------------

route("GET /api/management/llm/usage", (): LlmUsageGlobal => ({
  total_spend: Number(llmUsage.reduce((a, r) => a + r.spend, 0).toFixed(2)),
  by_dev: llmUsage.slice().sort((a, b) => b.spend - a.spend),
}));

// ---- Heatmap de actividad ------------------------------------------------

/** dow 0..6 con 0 = lunes (convención del endpoint, no la de JS). */
function dowMondayFirst(date: Date): number {
  return (date.getUTCDay() + 6) % 7;
}

route("GET /api/management/reports/activity-heatmap", (req: MockRequest) => {
  const since = qStr(req, "since");
  const until = qStr(req, "until");
  const devEmail = qStr(req, "dev_email");
  const teamSlug = qStr(req, "team_role_slug");
  const sourcesParam = qStr(req, "sources");

  const wantProgress = !sourcesParam || sourcesParam.includes("progress_entry");
  const wantEvents = !sourcesParam || sourcesParam.includes("plan_event");

  const sinceMs = since ? Date.parse(since) : Number.NEGATIVE_INFINITY;
  const untilMs = until ? Date.parse(until) + 86_400_000 : Number.POSITIVE_INFINITY;

  const teamDevIds = teamSlug
    ? memberships.filter((m) => m.team_role.slug === teamSlug).map((m) => m.dev.id)
    : null;

  interface Sample {
    devId: number;
    at: string;
  }
  const samples: Sample[] = [];

  if (wantProgress) {
    for (const p of allProgress()) {
      samples.push({ devId: p.author_dev_id, at: p.created_at });
    }
  }
  if (wantEvents) {
    for (const e of allPlanEvents()) {
      if (e.actor_dev_id === null) continue;
      samples.push({ devId: e.actor_dev_id, at: e.created_at });
    }
  }

  const filtered = samples.filter((s) => {
    const t = Date.parse(s.at);
    if (t < sinceMs || t > untilMs) return false;
    if (devEmail && devById(s.devId)?.email !== devEmail) return false;
    if (teamDevIds && !teamDevIds.includes(s.devId)) return false;
    return true;
  });

  // Matriz sparse dow × hora.
  const cellMap = new Map<string, ActivityHeatmapCell>();
  const perDev = new Map<number, Map<string, ActivityHeatmapCell>>();

  for (const s of filtered) {
    const d = new Date(s.at);
    const dow = dowMondayFirst(d);
    const hour = d.getUTCHours();
    const key = `${dow}:${hour}`;

    const cell = cellMap.get(key);
    if (cell) cell.count += 1;
    else cellMap.set(key, { dow, hour, count: 1 });

    let devCells = perDev.get(s.devId);
    if (!devCells) {
      devCells = new Map();
      perDev.set(s.devId, devCells);
    }
    const devCell = devCells.get(key);
    if (devCell) devCell.count += 1;
    else devCells.set(key, { dow, hour, count: 1 });
  }

  const cells = [...cellMap.values()];

  const byDow = Array.from({ length: 7 }, (_, dow) => ({
    dow,
    count: cells.filter((c) => c.dow === dow).reduce((a, c) => a + c.count, 0),
  }));
  const byHour = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    count: cells.filter((c) => c.hour === hour).reduce((a, c) => a + c.count, 0),
  }));

  const byDev: ActivityHeatmapDevBreakdown[] = devEmail
    ? []
    : [...perDev.entries()]
        .map(([devId, map]) => {
          const dev = devById(devId);
          const devCells = [...map.values()];
          return {
            dev_id: devId,
            email: dev?.email ?? `dev${devId}@example.test`,
            name: dev?.name ?? `Dev #${devId}`,
            total: devCells.reduce((a, c) => a + c.count, 0),
            cells: devCells,
          };
        })
        .sort((a, b) => b.total - a.total)
        .slice(0, 50);

  return {
    since: since ?? "",
    until: until ?? "",
    tz: TZ,
    sources: [
      ...(wantProgress ? (["progress_entry"] as const) : []),
      ...(wantEvents ? (["plan_event"] as const) : []),
    ],
    total_events: filtered.length,
    cells,
    marginals: { by_dow: byDow, by_hour: byHour },
    top_buckets: cells.slice().sort((a, b) => b.count - a.count).slice(0, 10),
    by_dev: byDev,
  };
});

// ---- TimeWatch -----------------------------------------------------------

route("GET /api/management/time/config", (): TimeWatchConfig => timeConfig);

route("PATCH /api/management/time/config", (req: MockRequest): TimeWatchConfig => {
  const body = req.body;
  if (typeof body.enabled === "boolean") timeConfig.enabled = body.enabled;
  if (typeof body.visibility === "string") {
    timeConfig.visibility = body.visibility as TimeWatchVisibility;
  }
  if (typeof body.idle_threshold_seconds === "number") {
    timeConfig.idle_threshold_seconds = body.idle_threshold_seconds;
  }
  if (typeof body.daily_cap_seconds === "number") {
    timeConfig.daily_cap_seconds = body.daily_cap_seconds;
  }
  if (Array.isArray(body.sources_allowed)) {
    timeConfig.sources_allowed = body.sources_allowed as string[];
  }
  // PATCH semantics del BE: la lista de overrides llega completa, no como diff.
  if (Array.isArray(body.scope_overrides)) {
    timeConfig.scope_overrides = body.scope_overrides as TimeWatchScopeOverride[];
  }
  if (body.pause_until === null || typeof body.pause_until === "string") {
    timeConfig.pause_until = body.pause_until as string | null;
  }
  return timeConfig;
});

route("GET /api/management/time/me/today", () => {
  const total = todaySessions.reduce((a, s) => a + s.total_active_seconds, 0);
  return {
    day_utc: new Date().toISOString().slice(0, 10),
    totals: {
      active_seconds: total,
      sessions: todaySessions.length,
      pending_heartbeats: 0,
    },
    sessions: todaySessions,
  };
});

route("GET /api/management/metrics/devs/:id/timesheet", (req: MockRequest) => {
  const devId = Number(req.params.id);
  const dev = devById(devId);
  if (!dev) throw notFound(`No existe el dev #${devId}.`);

  const weekIso = qStr(req, "week") ?? isoWeek(new Date());
  // Offset 0..6 = los últimos 7 días. El dataset local no indexa por semana
  // ISO real; se devuelve la ventana de 7 días más reciente.
  const byDay: TimesheetDayEntry[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const sessions = sessionsByDayOffset.get(offset) ?? [];
    const date = new Date(Date.now() - offset * 86_400_000).toISOString().slice(0, 10);
    byDay.push({
      date,
      sessions: sessions.length,
      active_seconds: sessions.reduce((a, s) => a + s.total_active_seconds, 0),
    });
  }

  return {
    target: { id: dev.id, email: dev.email },
    week_iso: weekIso,
    totals: {
      days_with_sessions: byDay.filter((d) => d.sessions > 0).length,
      sessions: byDay.reduce((a, d) => a + d.sessions, 0),
      active_seconds: byDay.reduce((a, d) => a + d.active_seconds, 0),
    },
    by_day: byDay,
    source: "agent_hook",
  };
});

route("GET /api/management/metrics/plans/:id/time", (req: MockRequest): PlanTimeAggregate => {
  const planId = Number(req.params.id);
  if (!planById(planId)) throw notFound(`No existe el plan #${planId}.`);

  const related = [...sessionsByDayOffset.values()]
    .flat()
    .filter((s) => s.related_plan_id === planId);

  const byDevMap = new Map<number, { active: number; sessions: number }>();
  for (const s of related) {
    // Las sesiones del dataset no llevan dev; se atribuyen al caller, que es
    // el único con timesheet propio en modo local.
    const bucket = byDevMap.get(CURRENT_DEV_ID) ?? { active: 0, sessions: 0 };
    bucket.active += s.total_active_seconds;
    bucket.sessions += 1;
    byDevMap.set(CURRENT_DEV_ID, bucket);
  }

  const byDev = [...byDevMap.entries()].map(([devId, v]) => ({
    dev_id: devId,
    email: devById(devId)?.email ?? "",
    active_seconds: v.active,
    sessions: v.sessions,
  }));

  return {
    plan_id: planId,
    totals: {
      sessions: related.length,
      active_seconds: related.reduce((a, s) => a + s.total_active_seconds, 0),
    },
    by_dev: byDev,
    by_attribution: {
      explicit: related.filter((s) => s.attribution_source === "explicit").length,
      by_scope: related.filter((s) => s.attribution_source === "by_scope").length,
      by_files: related.filter((s) => s.attribution_source === "by_files").length,
    },
    source: "agent_hook",
  };
});

/** `YYYY-Www` según ISO-8601. */
function isoWeek(date: Date): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export { devs };
