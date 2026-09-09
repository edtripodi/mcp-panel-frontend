// Sandbox de backends: estado del mount, lease, cola, worktrees, historial y
// commits del host.
//
// El lease es la única pieza con estado "vivo" del mock: pedirlo, renovarlo y
// liberarlo cambian de verdad el `MountState`, así que la UI de /sandbox se
// puede recorrer entera.

import type {
  MountCommitAttribution,
  MountDiffResponse,
  MountsBulkHistoryResponse,
  MountsBulkResponse,
  MountState,
  MountWorktreeItem,
  RequestMountResponse,
  WorktreeGitStatusResponse,
} from "../../api/types";
import { CURRENT_DEV_ID, devById, serviceSlugs } from "../data/catalog";
import {
  addMountEvent,
  branchesOf,
  commitsOf,
  findCommit,
  historyOf,
  leaseTokens,
  mountOf,
  mounts,
  opsJobSeq,
  worktreesOf,
} from "../data/infra";
import { featureJobs, fixJobs } from "../data/pipeline";
import { planById, planProgress, plans } from "../data/plans";
import {
  badRequest,
  bBool,
  bNum,
  bStr,
  conflict,
  notFound,
  qList,
  qNum,
  qStr,
  requireStr,
  withStatus,
  type MockRequest,
} from "../http";
import { route } from "../router";

const LEASE_TTL_SEC = 3600;

// ---- Bulk (rutas literales primero) --------------------------------------

route("GET /api/management/services/mounts", (req: MockRequest): MountsBulkResponse => {
  const enrichGit = (qStr(req, "enrich") ?? "").includes("git");
  const onlySlugs = qList(req, "service_slug");

  const results = serviceSlugs
    .filter((slug) => onlySlugs.length === 0 || onlySlugs.includes(slug))
    .map((slug) => {
      const mount = mounts.get(slug)!;
      const worktrees = worktreesOf(slug);
      const applied = worktrees.find((w) => w.label === mount.applied_label);
      const canonical = worktrees.find((w) => w.label === "canonical");
      const lease = mount.lease;

      const heldByKind = !lease?.held
        ? null
        : lease.held_by_me
          ? "self"
          : lease.held_by_kind === "autofix"
            ? "autofix"
            : "dev";

      return {
        service_slug: slug,
        initialized: mount.initialized ?? true,
        applied_label: mount.applied_label ?? null,
        held_by_dev_id: lease?.held_by_dev_id ?? null,
        held_by_kind: heldByKind as MountsBulkResponse["results"][number]["held_by_kind"],
        expires_in_sec: lease?.expires_in_sec ?? null,
        queue_length: mount.queue.length,
        worktrees_count: worktrees.length,
        applied_git: enrichGit && applied?.git
          ? {
              ref: applied.git.ref,
              head_sha: applied.git.head_sha,
              head_short: applied.git.head_short,
              head_subject: applied.git.head_subject,
              head_author: applied.git.head_author,
              head_author_email: applied.git.head_author_email,
              head_at: applied.git.head_at,
              dirty: applied.git.dirty,
            }
          : null,
        canonical_head_sha: enrichGit ? canonical?.git?.head_sha ?? null : undefined,
      };
    });

  return { results };
});

route("GET /api/management/services/mounts/history", (req: MockRequest): MountsBulkHistoryResponse => {
  const limit = qNum(req, "limit") ?? 20;
  const onlySlugs = qList(req, "service_slug");

  return {
    results: serviceSlugs
      .filter((slug) => onlySlugs.length === 0 || onlySlugs.includes(slug))
      .map((slug) => ({
        service_slug: slug,
        events: historyOf(slug).slice(0, limit),
      })),
  };
});

// ---- Mount de un service -------------------------------------------------

function requireMount(slug: string): MountState {
  const mount = mountOf(slug);
  if (!mount) throw notFound(`No existe el sandbox del service "${slug}".`);
  return mount;
}

route("GET /api/management/services/:slug/mount", (req: MockRequest) => {
  const mount = requireMount(req.params.slug);
  const withGit = (qStr(req, "git") ?? "true") !== "false";
  if (withGit) return mount;
  // `?git=false` saltea el enrich (hot-path del BE).
  return {
    ...mount,
    worktrees: worktreesOf(req.params.slug).map((w) => ({ ...w, git: null })),
  };
});

route("POST /api/management/services/:slug/mount", (req: MockRequest): RequestMountResponse => {
  const slug = req.params.slug;
  const mount = requireMount(slug);
  const label = requireStr(req, "label");
  const priority = bNum(req, "priority") ?? 0;
  const preempt = bBool(req, "preempt") ?? false;

  const worktrees = worktreesOf(slug).map((w) => w.label);
  if (!worktrees.includes(label)) {
    throw badRequest("unknown_worktree", `El sandbox no tiene el worktree "${label}".`);
  }

  const lease = mount.lease;
  const heldByOther = lease?.held && !lease.held_by_me;

  if (heldByOther && !preempt) {
    // Se encola detrás de quien lo tenga.
    const position = mount.queue.length + 1;
    mount.queue.push({
      position,
      priority: priority as 0 | 10 | 20 | 30,
      dev_id: CURRENT_DEV_ID,
      label,
      requested_at: new Date().toISOString(),
    });
    addMountEvent(slug, "queued", CURRENT_DEV_ID, null, label, { priority });
    return { state: "queued", position };
  }

  if (heldByOther && preempt) {
    addMountEvent(slug, "preempted", CURRENT_DEV_ID, mount.applied_label ?? null, label, null);
  }

  const token = `lease-${slug}-${Date.now()}`;
  leaseTokens.set(slug, token);
  const previous = mount.applied_label ?? null;

  mount.applied_label = label;
  mount.lease = {
    held: true,
    held_by_me: true,
    held_by_kind: "dev",
    held_by_dev_id: CURRENT_DEV_ID,
    held_label: devById(CURRENT_DEV_ID)?.name ?? "yo",
    held_until: new Date(Date.now() + LEASE_TTL_SEC * 1000).toISOString(),
    expires_in_sec: LEASE_TTL_SEC,
    expired: false,
  };
  mount.held_by_dev_id = CURRENT_DEV_ID;
  mount.expires_in_sec = LEASE_TTL_SEC;
  mount.last_flip = {
    label,
    status: "done",
    error: null,
    finished_at: new Date().toISOString(),
  };
  addMountEvent(slug, "granted", CURRENT_DEV_ID, previous, label, null);

  return { state: "granted", lease_token: token, expires_in_sec: LEASE_TTL_SEC };
});

route("POST /api/management/services/:slug/mount/renew", (req: MockRequest) => {
  const slug = req.params.slug;
  const mount = requireMount(slug);
  const token = requireStr(req, "lease_token");
  if (leaseTokens.get(slug) !== token) {
    throw conflict("invalid_lease_token", "El lease token no corresponde al lease vigente.");
  }

  if (mount.lease) {
    mount.lease.held_until = new Date(Date.now() + LEASE_TTL_SEC * 1000).toISOString();
    mount.lease.expires_in_sec = LEASE_TTL_SEC;
    mount.lease.expired = false;
  }
  mount.expires_in_sec = LEASE_TTL_SEC;
  addMountEvent(slug, "renewed", CURRENT_DEV_ID, null, mount.applied_label ?? null, null);

  return { expires_in_sec: LEASE_TTL_SEC };
});

route("POST /api/management/services/:slug/mount/release", (req: MockRequest) => {
  const slug = req.params.slug;
  const mount = requireMount(slug);
  const token = requireStr(req, "lease_token");
  if (leaseTokens.get(slug) !== token) {
    throw conflict("invalid_lease_token", "El lease token no corresponde al lease vigente.");
  }

  leaseTokens.delete(slug);
  const next = mount.queue.shift() ?? null;
  mount.queue = mount.queue.map((item, i) => ({ ...item, position: i + 1 }));

  if (next) {
    // El siguiente de la cola hereda el lease.
    mount.applied_label = next.label ?? mount.applied_label;
    mount.lease = {
      held: true,
      held_by_me: next.dev_id === CURRENT_DEV_ID,
      held_by_kind: "dev",
      held_by_dev_id: next.dev_id,
      held_label: devById(next.dev_id)?.name ?? null,
      held_until: new Date(Date.now() + LEASE_TTL_SEC * 1000).toISOString(),
      expires_in_sec: LEASE_TTL_SEC,
      expired: false,
    };
    mount.held_by_dev_id = next.dev_id;
    mount.expires_in_sec = LEASE_TTL_SEC;
  } else {
    mount.applied_label = "canonical";
    mount.lease = {
      held: false,
      held_by_me: false,
      held_by_kind: "free",
      held_by_dev_id: null,
      held_label: null,
      held_until: null,
      expires_in_sec: null,
      expired: false,
    };
    mount.held_by_dev_id = null;
    mount.expires_in_sec = null;
  }

  addMountEvent(slug, "released", CURRENT_DEV_ID, null, mount.applied_label ?? null, null);
  return { released: true, next_holder_dev_id: next?.dev_id ?? null };
});

route("GET /api/management/services/:slug/mount/history", (req: MockRequest) => {
  const slug = req.params.slug;
  requireMount(slug);

  const limit = Math.min(qNum(req, "limit") ?? 50, 200);
  const cursor = qNum(req, "cursor");
  const all = historyOf(slug);

  // Paginación keyset por id descendente.
  const start = cursor !== undefined ? all.findIndex((e) => e.id === cursor) + 1 : 0;
  const page = all.slice(start, start + limit);
  const hasMore = start + page.length < all.length;

  return {
    service_slug: slug,
    events: page,
    next_cursor: hasMore ? page[page.length - 1]?.id ?? null : null,
  };
});

route("GET /api/management/services/:slug/mount/recent_commits", (req: MockRequest) => {
  const slug = req.params.slug;
  requireMount(slug);

  const worktree = qStr(req, "worktree") ?? "canonical";
  const branch = qStr(req, "branch") ?? qStr(req, "ref");
  const limit = Math.min(qNum(req, "limit") ?? 5, 20);

  // Con `branch=` resolvemos contra el modelo de branches (v2): si está
  // checked out en algún worktree, sus commits son los de ese worktree; si
  // es remota sin checkout local, no hay historial propio en el dataset —
  // caemos al de `canonical` como aproximación (mismo criterio "mejor algo
  // consistente que nada" que el resto del mock).
  const matchedBranch = branch
    ? branchesOf(slug).find((b) => b.name === branch)
    : undefined;
  const effectiveWorktree = matchedBranch
    ? matchedBranch.checked_out_in ?? "canonical"
    : worktree;

  const commits = commitsOf(slug, effectiveWorktree).slice(0, limit);
  const wt = worktreesOf(slug).find((w) => w.label === effectiveWorktree);

  // `recent_commits` es el único endpoint que hace el join contra los planes.
  const withLinks = commits.map((c) => {
    const entry = plans
      .flatMap((p) => (planProgress.get(p.id) ?? []).map((e) => ({ plan: p, entry: e })))
      .find((x) => x.entry.git_head_sha === c.sha);
    return {
      ...c,
      linked_plan_ref: entry
        ? { id: entry.plan.id, kind: entry.plan.kind, title: entry.plan.title }
        : null,
    };
  });

  return {
    service_slug: slug,
    worktree: effectiveWorktree,
    ref: branch ?? wt?.git?.ref ?? null,
    commits: withLinks,
  };
});

route("GET /api/management/services/:slug/mount/diff", (req: MockRequest): MountDiffResponse => {
  const slug = req.params.slug;
  requireMount(slug);

  const left = qStr(req, "left") ?? "canonical";
  const right = qStr(req, "right");
  if (!right) throw badRequest("missing_param", "Falta el parámetro `right`.");

  const worktrees = worktreesOf(slug);
  const leftWt = worktrees.find((w) => w.label === left);
  const rightWt = worktrees.find((w) => w.label === right);
  if (!leftWt || !rightWt) {
    throw notFound("Alguno de los worktrees del diff no existe.");
  }

  const leftCommits = commitsOf(slug, left).map((c) => c.sha);
  const rightCommits = commitsOf(slug, right).map((c) => c.sha);
  const ahead = rightCommits.filter((s) => !leftCommits.includes(s)).length;
  const behind = leftCommits.filter((s) => !rightCommits.includes(s)).length;

  return {
    left: { label: left, path: `/srv/worktrees/${slug}/${left}`, head_sha: leftWt.git?.head_sha ?? null },
    right: { label: right, path: `/srv/worktrees/${slug}/${right}`, head_sha: rightWt.git?.head_sha ?? null },
    ahead,
    behind,
    files_changed: ahead * 3 + behind,
    additions: ahead * 47,
    deletions: behind * 19,
  };
});

route("GET /api/management/services/:slug/mount/commits/:sha", (req: MockRequest) => {
  const slug = req.params.slug;
  requireMount(slug);

  const hit = findCommit(slug, req.params.sha);
  if (!hit) throw notFound(`No se encontró el commit ${req.params.sha} en ${slug}.`);

  // Atribución: se cruza contra las 4 fuentes en el mismo orden de confianza
  // que documenta el backend.
  let attribution: MountCommitAttribution = {
    source: null,
    plan: null,
    approved_by: null,
    closed_by: null,
    event_at: null,
  };

  const featureJob = featureJobs.find((f) => f.result_commit === hit.commit.sha);
  const fixJob = fixJobs.find((f) => f.result_commit === hit.commit.sha);
  const progressHit = plans
    .flatMap((p) => (planProgress.get(p.id) ?? []).map((e) => ({ plan: p, entry: e })))
    .find((x) => x.entry.git_head_sha === hit.commit.sha);

  const toPlanRef = (planId: number) => {
    const plan = planById(planId);
    if (!plan) return null;
    return {
      id: plan.id,
      kind: plan.kind,
      title: plan.title,
      status: plan.status,
      scope_type: plan.scope_type,
      scope_id: plan.scope_id,
    };
  };
  const toDev = (devId: number) => {
    const d = devById(devId);
    return d ? { id: d.id, name: d.name, email: d.email } : null;
  };

  if (featureJob) {
    attribution = {
      source: "feature_job",
      feature_job_id: featureJob.id,
      plan: toPlanRef(featureJob.plan_id),
      approved_by: toDev(CURRENT_DEV_ID),
      closed_by: toDev(CURRENT_DEV_ID),
      event_at: featureJob.finished_at ?? null,
    };
  } else if (progressHit) {
    attribution = {
      source: "progress_entry",
      plan: toPlanRef(progressHit.plan.id),
      approved_by: null,
      closed_by: toDev(progressHit.entry.author_dev_id),
      event_at: progressHit.entry.created_at,
    };
  } else if (fixJob) {
    attribution = {
      source: "fix_job",
      fix_job_id: fixJob.id,
      plan: toPlanRef(fixJob.plan_id),
      approved_by: null,
      closed_by: null,
      event_at: fixJob.finished_at,
    };
  }

  return {
    service_slug: slug,
    worktree: hit.worktree,
    commit: hit.commit,
    attribution,
  };
});

// ---- Worktrees -----------------------------------------------------------

route("GET /api/management/services/:slug/worktrees", (req: MockRequest): MountWorktreeItem[] => {
  requireMount(req.params.slug);
  return worktreesOf(req.params.slug);
});

route("POST /api/management/services/:slug/worktrees", (req: MockRequest) => {
  const slug = req.params.slug;
  const mount = requireMount(slug);
  const label = requireStr(req, "label");
  const ref = requireStr(req, "ref");

  if (worktreesOf(slug).some((w) => w.label === label)) {
    throw conflict("worktree_exists", `Ya existe un worktree "${label}".`);
  }

  // La operación es asíncrona en el BE (devuelve un ops_job), pero el efecto
  // se aplica al toque para que la tabla lo muestre en el próximo refetch.
  mount.worktrees.push({
    label,
    branch: ref,
    kind: "lease",
    last_mounted_at: null,
    git: {
      ref,
      head_sha: null,
      head_short: null,
      head_subject: null,
      dirty: false,
      head_author: null,
      head_author_email: null,
      head_at: null,
    },
  });
  addMountEvent(slug, "worktree_created", CURRENT_DEV_ID, null, label, { ref });

  return withStatus(202, {
    ops_job_id: opsJobSeq(),
    status: "done",
    kind: "create_worktree",
  });
});

route("DELETE /api/management/services/:slug/worktrees/:label", (req: MockRequest) => {
  const slug = req.params.slug;
  const mount = requireMount(slug);
  const label = req.params.label;

  if (label === "canonical") {
    throw conflict("canonical_protected", "El worktree canonical no se puede borrar.");
  }
  const idx = mount.worktrees.findIndex(
    (w) => (typeof w === "string" ? w : w.label) === label,
  );
  if (idx === -1) throw notFound(`No existe el worktree "${label}".`);
  if (mount.applied_label === label) {
    throw conflict("worktree_applied", "No se puede borrar el worktree que está aplicado.");
  }

  mount.worktrees.splice(idx, 1);
  addMountEvent(slug, "worktree_removed", CURRENT_DEV_ID, label, null, null);

  return withStatus(202, {
    ops_job_id: opsJobSeq(),
    status: "done",
    kind: "remove_worktree",
  });
});

route("GET /api/management/services/:slug/worktrees/:label/git", (req: MockRequest): WorktreeGitStatusResponse => {
  const slug = req.params.slug;
  requireMount(slug);
  const label = req.params.label;
  const wt = worktreesOf(slug).find((w) => w.label === label);
  if (!wt) throw notFound(`No existe el worktree "${label}".`);

  const logLimit = Math.min(qNum(req, "log_limit") ?? 10, 50);
  const commits = commitsOf(slug, label).slice(0, logLimit);
  const canonicalShas = commitsOf(slug, "canonical").map((c) => c.sha);

  const headSha = wt.git?.head_sha ?? null;
  return {
    service_slug: slug,
    worktree: label,
    branch: wt.branch ?? wt.git?.ref ?? null,
    head: headSha ? { short: headSha.slice(0, 7), in_remote: canonicalShas.includes(headSha) } : null,
    dirty: wt.git?.dirty ?? false,
    ahead: commits.filter((c) => !canonicalShas.includes(c.sha)).length,
    behind: label === "canonical" ? 0 : Math.max(0, canonicalShas.length - commits.length),
    log: commits,
  };
});
