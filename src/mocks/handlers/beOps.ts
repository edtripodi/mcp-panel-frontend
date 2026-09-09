// Operativa BE en producción (sprint 128, plan #2528): prod-status,
// migraciones (live + history), migrate/restart/exec y su historial de
// comandos. 8 endpoints cerrados en la macro cross-stack #2512 — acá van los
// 6 que no vivían ya en otro handler (`deploys`/`deploy` siguen en
// `registry.ts`, que es donde nació el resto del circuito de deploys).

import type {
  BeProdStatusResponse,
  CommandsResponse,
  MigrationsHistoryResponse,
  MigrationsLiveResponse,
  PostBeOperationResponse,
  PostExecResponse,
  ServiceBranchesResponse,
} from "../../api/types";
import { CURRENT_DEV_ID, devById, serviceSlugs, services } from "../data/catalog";
import {
  beProdRemote,
  branchesOf,
  commandsBySlug,
  commandSeq,
  commandsOf,
  deploysOf,
  migrationsHistoryOf,
  migrationSnapshots,
  migrationSnapshotSeq,
  mountOf,
  worktreesOf,
} from "../data/infra";
import {
  badRequest,
  bStr,
  notFound,
  qNum,
  qStr,
  withStatus,
  type MockRequest,
} from "../http";
import { route } from "../router";

const REMOTE_SETTLE_MS = 2500;

// Comandos vetados siempre, alineado con la allowlist del hook de `.1`
// (ver `extractApiError` — 400 `command_denied`).
const DENIED_COMMANDS = new Set([
  "shell", "dbshell", "flush", "sqlflush", "migrate", "makemigrations",
]);
const COMMAND_RE = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
const ARG_RE = /^[A-Za-z0-9@=:,./_-]{1,128}$/;

function requireService(slug: string) {
  const service = services.find((s) => s.slug === slug);
  if (!service) throw notFound(`No existe el service "${slug}".`);
  return service;
}

route("GET /api/management/services/prod-status", (): BeProdStatusResponse => {
  const items = serviceSlugs.map((slug) => {
    const remote = beProdRemote.get(slug)!;
    const history = deploysOf(slug);
    const last = history[0] ?? null;
    return {
      service_slug: slug,
      remote: {
        project: remote.project,
        dir: remote.dir,
        current_version: remote.current_version,
        auto_migrate: remote.auto_migrate,
        migrate_mode: remote.migrate_mode,
        last_migration: null,
        last_deploy: last
          ? {
              id: last.id,
              project: remote.project,
              dir: remote.dir,
              version: last.version,
              recreate: "deploy" as const,
              status: last.status,
              requested_by: last.requested_by.email,
              source_ip: "10.0.10.4",
              started_at: last.created_at,
              finished_at: last.status === "success" || last.status === "failed" ? last.created_at : null,
              error_message: last.status === "failed" ? "compose up devolvió exit code 1" : null,
              created_at: last.created_at,
            }
          : null,
      },
      promotions: { service_slug: slug, last, history },
    };
  });
  return { items, remote_reachable: true, remote_error: null };
});

route("GET /api/management/services/:slug/migrations", (req: MockRequest): MigrationsLiveResponse => {
  const slug = req.params.slug;
  const service = requireService(slug);
  const remote = beProdRemote.get(slug)!;
  const refresh = qStr(req, "refresh") === "true";
  return {
    projects: [
      {
        service_slug: slug,
        project: service.name,
        version: remote.current_version,
        ok: remote.dirty_apps.length === 0,
        error: null,
        checked_at: Date.now(),
        settings_module: `${slug}.settings`,
        mode: remote.migrate_mode,
        applied_now: [],
        conflicts: {},
        dirty_apps: remote.dirty_apps,
        pending: remote.pending,
        out_of_scope_pending: {},
        unknown_apps: [],
        apps_total: 12,
        cached: !refresh,
        auto_migrate: remote.auto_migrate,
        migrate_mode: remote.migrate_mode,
      },
    ],
  };
});

route("GET /api/management/services/:slug/migrations/history", (req: MockRequest): MigrationsHistoryResponse => {
  const slug = req.params.slug;
  requireService(slug);
  const limit = Math.min(qNum(req, "limit") ?? 50, 500);
  const offset = qNum(req, "offset") ?? 0;
  const all = migrationsHistoryOf(slug);
  return { snapshots: all.slice(offset, offset + limit) };
});

route("POST /api/management/services/:slug/migrate", (req: MockRequest) => {
  const slug = req.params.slug;
  const service = requireService(slug);
  const remote = beProdRemote.get(slug)!;
  const dev = devById(CURRENT_DEV_ID)!;
  const remoteId = 600 + Math.floor(Math.random() * 300);
  const now = new Date().toISOString();

  const request: PostBeOperationResponse = {
    id: commandSeq(),
    service_slug: slug,
    project: service.name,
    version: remote.current_version ?? "latest",
    status: "requested",
    remote_deploy_id: remoteId,
    last_event_id: null,
    detail: null,
    requested_by: { id: dev.id, name: dev.name, email: dev.email },
    created_at: now,
    recreate: "migrate",
    remote: { accepted: true, reason: null, deploy_id: remoteId },
  };

  const history = deploysOf(slug);
  history.unshift(request);

  const appliedApps = [...remote.dirty_apps];
  setTimeout(() => {
    request.status = "success";
    remote.dirty_apps = [];
    remote.pending = {};
    const snapshots = migrationSnapshots.get(slug) ?? [];
    snapshots.unshift({
      id: migrationSnapshotSeq(),
      project: service.name,
      deploy_id: request.id,
      phase: "apply",
      version: remote.current_version,
      mode: remote.migrate_mode,
      ok: true,
      conflicts: {},
      dirty_apps: [],
      pending: {},
      applied_now: appliedApps,
      error: null,
      created_at: new Date().toISOString(),
    });
    migrationSnapshots.set(slug, snapshots);
  }, REMOTE_SETTLE_MS);

  return withStatus(202, request);
});

route("POST /api/management/services/:slug/restart", (req: MockRequest) => {
  const slug = req.params.slug;
  const service = requireService(slug);
  const remote = beProdRemote.get(slug)!;
  const dev = devById(CURRENT_DEV_ID)!;
  const remoteId = 700 + Math.floor(Math.random() * 300);
  const now = new Date().toISOString();

  const request: PostBeOperationResponse = {
    id: commandSeq(),
    service_slug: slug,
    project: service.name,
    version: remote.current_version ?? "latest",
    status: "requested",
    remote_deploy_id: remoteId,
    last_event_id: null,
    detail: null,
    requested_by: { id: dev.id, name: dev.name, email: dev.email },
    created_at: now,
    recreate: "restart",
    remote: { accepted: true, reason: null, deploy_id: remoteId },
  };
  deploysOf(slug).unshift(request);

  setTimeout(() => {
    request.status = "success";
  }, REMOTE_SETTLE_MS);

  return withStatus(202, request);
});

route("POST /api/management/services/:slug/exec", (req: MockRequest) => {
  const slug = req.params.slug;
  const service = requireService(slug);
  const command = bStr(req, "command");
  if (!command) throw badRequest("invalid_command", "Falta el comando.");
  if (DENIED_COMMANDS.has(command)) {
    throw badRequest("command_denied", command);
  }
  if (!COMMAND_RE.test(command)) {
    throw badRequest("invalid_command", command);
  }
  const args = Array.isArray(req.body.args) ? (req.body.args as unknown[]).map(String) : [];
  for (const arg of args) {
    if (!ARG_RE.test(arg)) throw badRequest("invalid_arg", arg);
  }

  const dev = devById(CURRENT_DEV_ID)!;
  const remoteId = 800 + Math.floor(Math.random() * 300);
  const now = new Date().toISOString();
  const request: PostExecResponse = {
    id: commandSeq(),
    service_slug: slug,
    project: service.name,
    command,
    args,
    status: "requested",
    detail: null,
    remote_deploy_id: remoteId,
    requested_by: { id: dev.id, name: dev.name, email: dev.email },
    created_at: now,
    remote: { accepted: true, reason: null, deploy_id: remoteId },
  };
  const history = commandsBySlug.get(slug) ?? [];
  history.unshift(request);
  commandsBySlug.set(slug, history);

  setTimeout(() => {
    request.status = "success";
  }, REMOTE_SETTLE_MS);

  return withStatus(202, request);
});

route("GET /api/management/services/commands", (): CommandsResponse => {
  const items = serviceSlugs.map((slug) => {
    const history = commandsOf(slug);
    return { service_slug: slug, last: history[0] ?? null, history };
  });
  return { items, count: items.length };
});

route("GET /api/management/services/:slug/branches", (req: MockRequest): ServiceBranchesResponse => {
  const slug = req.params.slug;
  requireService(slug);
  const worktree = qStr(req, "worktree") ?? "canonical";
  const includeRemote = qStr(req, "include_remote") !== "false";
  const limit = Math.min(qNum(req, "limit") ?? 200, 1000);

  const wt = worktreesOf(slug).find((w) => w.label === worktree);
  const mount = mountOf(slug);
  let branches = branchesOf(slug);
  if (!includeRemote) branches = branches.filter((b) => b.kind === "local");
  const total = branches.length;
  const truncated = branches.length > limit;
  branches = branches.slice(0, limit);

  return {
    resolved_from: { worktree, path: `/srv/worktrees/${slug}/${worktree}` },
    applied_label: mount?.applied_label ?? null,
    worktrees: worktreesOf(slug).map((w) => ({
      path: `/srv/worktrees/${slug}/${w.label}`,
      branch: w.branch ?? null,
      detached: false,
      is_main: w.label === "canonical",
      label: w.label,
      head_sha: w.git?.head_sha ?? null,
      known_to_mount: true,
      is_applied: w.label === mount?.applied_label,
    })),
    branches,
    totals: {
      local: branches.filter((b) => b.kind === "local").length,
      remote: branches.filter((b) => b.kind === "remote").length,
      returned: branches.length,
      truncated,
    },
  };
});
