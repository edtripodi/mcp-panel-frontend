// Infraestructura: sandboxes (mount + lease + worktrees), commits del host,
// registry de imágenes, promociones a producción, builds de backend y deploys.
//
// Es la mitad "operaciones" del panel (/infraestructura, /sandbox,
// /deployments) y la que más shapes distintos tiene, porque cada pieza habla
// con un servidor remoto distinto en el mundo real.

import type {
  BeDeployRequest,
  BuildRequest,
  CommandRequest,
  FeMountRequestRow,
  MigrationSnapshot,
  MountCommit,
  MountEvent,
  MountState,
  MountWorktreeItem,
  Promotion,
  RegistryImage,
  RegistryMountsItem,
  RegistryReposItem,
  RegistryToken,
  RemoteMount,
  ServiceBranch,
} from "../../api/types";
import {
  CURRENT_DEV_ID,
  devById,
  fpSlugs,
  frontendProjects,
  humanDevIds,
  services,
  serviceSlugs,
} from "./catalog";
import { actor } from "./plans";
import {
  DAY,
  HOUR,
  MINUTE,
  chance,
  fakeSha,
  int,
  isoAgo,
  isoAt,
  makeSeq,
  pick,
  rng,
} from "./rng";

export const mountEventSeq = makeSeq(30000);
export const opsJobSeq = makeSeq(31000);
export const promotionSeq = makeSeq(32000);
export const remoteMountSeq = makeSeq(33000);
export const buildSeq = makeSeq(34000);
export const beDeploySeq = makeSeq(35000);
export const registryTokenSeq = makeSeq(36000);

const COMMIT_SUBJECTS = [
  "fix: corrige el cálculo del total al quitar un ítem",
  "feat: agrega exportación XLSX al listado filtrado",
  "refactor: unifica el manejo de errores de la API",
  "chore: actualiza dependencias del worker",
  "test: cubre el caso borde del filtro por fecha",
  "perf: precomputa agregados del reporte mensual",
  "docs: documenta el contrato del endpoint de búsqueda",
  "fix: evita el reintento infinito del webhook de pagos",
];

function makeCommit(offsetMs: number): MountCommit {
  const sha = fakeSha();
  const devId = pick(humanDevIds);
  const dev = devById(devId)!;
  return {
    sha,
    short: sha.slice(0, 7),
    subject: pick(COMMIT_SUBJECTS),
    author_name: dev.name,
    author_email: dev.email,
    at: isoAt(offsetMs),
    parents: [fakeSha()],
    linked_plan_ref: null,
  };
}

/** Historial de commits por (service, worktree). Se genera una vez para que
 *  el mismo SHA siga existiendo entre pantallas (el detalle de commit lo
 *  busca por SHA). */
export const commitsByWorktree = new Map<string, MountCommit[]>();

function commitKey(slug: string, worktree: string): string {
  return `${slug}::${worktree}`;
}

// ---- Worktrees y mounts --------------------------------------------------

const WORKTREE_LABELS = ["canonical", "feat-export", "fix-paginado", "spike-perf"];

function makeWorktree(slug: string, label: string, idx: number): MountWorktreeItem {
  const commits = Array.from({ length: int(4, 12) }, (_, i) =>
    makeCommit(-(i * int(4, 40) * HOUR + idx * HOUR)),
  );
  commitsByWorktree.set(commitKey(slug, label), commits);
  const head = commits[0];
  const devId = pick(humanDevIds);
  const dev = devById(devId)!;

  return {
    label,
    branch: label === "canonical" ? "main" : label,
    kind: label === "canonical" ? "canonical" : "lease",
    last_mounted_at: idx === 0 ? isoAgo(int(1, 20) * HOUR) : chance(0.5) ? isoAgo(int(1, 15) * DAY) : null,
    git: {
      ref: label === "canonical" ? "main" : label,
      head_sha: head.sha,
      head_short: head.short,
      head_subject: head.subject,
      dirty: chance(0.25),
      head_author: dev.name,
      head_author_email: dev.email,
      head_at: head.at,
    },
  };
}

export const mounts = new Map<string, MountState>();

serviceSlugs.forEach((slug, i) => {
  const initialized = i !== serviceSlugs.length - 1; // uno sin inicializar
  const nWorktrees = initialized ? int(2, 4) : 0;
  const labels = WORKTREE_LABELS.slice(0, nWorktrees);
  const worktrees = labels.map((label, idx) => makeWorktree(slug, label, idx));

  const heldKind = i === 0 ? "dev" : i === 1 ? "autofix" : "free";
  const held = heldKind !== "free";
  const holderId = heldKind === "dev" ? (i === 0 ? CURRENT_DEV_ID : pick(humanDevIds)) : null;

  mounts.set(slug, {
    service_slug: slug,
    applied_label: initialized ? (i === 1 ? "feat-export" : "canonical") : undefined,
    initialized,
    last_flip: initialized && chance(0.6)
      ? {
          label: pick(labels),
          status: pick(["done", "done", "failed"]),
          error: null,
          finished_at: isoAgo(int(1, 40) * HOUR),
        }
      : null,
    stack_dir: initialized ? `/srv/stacks/${slug}` : undefined,
    link_path: initialized ? `/srv/stacks/${slug}/current` : undefined,
    lease: {
      held,
      held_by_me: holderId === CURRENT_DEV_ID,
      held_by_kind: heldKind,
      held_by_dev_id: holderId,
      held_label: held ? (heldKind === "autofix" ? "auto-fix worker" : devById(holderId!)?.name ?? null) : null,
      held_until: held ? isoAt(int(10, 90) * MINUTE) : null,
      expires_in_sec: held ? int(600, 5400) : null,
      expired: false,
    },
    held_by_dev_id: holderId,
    expires_in_sec: held ? int(600, 5400) : null,
    queue: held && chance(0.5)
      ? Array.from({ length: int(1, 2) }, (_, qi) => ({
          position: qi + 1,
          priority: pick([0, 10, 20, 30] as const),
          dev_id: pick(humanDevIds),
          label: pick(["fix-paginado", "spike-perf"]),
          requested_at: isoAgo(int(5, 60) * MINUTE),
        }))
      : [],
    worktrees,
  });
});

export function mountOf(slug: string): MountState | undefined {
  return mounts.get(slug);
}

export function worktreesOf(slug: string): MountWorktreeItem[] {
  const m = mounts.get(slug);
  if (!m) return [];
  return m.worktrees.filter((w): w is MountWorktreeItem => typeof w !== "string");
}

export function commitsOf(slug: string, worktree: string): MountCommit[] {
  return commitsByWorktree.get(commitKey(slug, worktree)) ?? [];
}

export function findCommit(slug: string, sha: string): { commit: MountCommit; worktree: string } | undefined {
  for (const [key, list] of commitsByWorktree.entries()) {
    if (!key.startsWith(`${slug}::`)) continue;
    const hit = list.find((c) => c.sha === sha || c.sha.startsWith(sha));
    if (hit) return { commit: hit, worktree: key.split("::")[1] };
  }
  return undefined;
}

// ---- Historial de mount (audit log del sandbox) --------------------------

const MOUNT_EVENT_KINDS = [
  "granted", "released", "renewed", "preempted", "claimed",
  "queued", "expired", "worktree_created", "worktree_removed",
];

export const mountHistory = new Map<string, MountEvent[]>();

for (const slug of serviceSlugs) {
  const labels = worktreesOf(slug).map((w) => w.label);
  const events: MountEvent[] = Array.from({ length: int(8, 24) }, (_, i) => {
    const kind = pick(MOUNT_EVENT_KINDS);
    return {
      id: mountEventSeq(),
      kind,
      dev_id: kind === "expired" ? null : pick(humanDevIds),
      from_label: labels.length ? pick(labels) : null,
      to_label: labels.length ? pick(labels) : null,
      payload: kind === "queued" ? { priority: pick([0, 10, 20, 30]) } : null,
      at: isoAgo(i * int(2, 18) * HOUR),
    };
  });
  mountHistory.set(slug, events.sort((a, b) => b.at.localeCompare(a.at)));
}

export function historyOf(slug: string): MountEvent[] {
  return mountHistory.get(slug) ?? [];
}

export function addMountEvent(
  slug: string,
  kind: string,
  devId: number | null,
  fromLabel: string | null,
  toLabel: string | null,
  payload: Record<string, unknown> | null = null,
): MountEvent {
  const ev: MountEvent = {
    id: mountEventSeq(),
    kind,
    dev_id: devId,
    from_label: fromLabel,
    to_label: toLabel,
    payload,
    at: new Date().toISOString(),
  };
  const list = mountHistory.get(slug) ?? [];
  list.unshift(ev);
  mountHistory.set(slug, list);
  return ev;
}

/** Leases activos por service, indexados por token. Los emite `POST /mount`. */
export const leaseTokens = new Map<string, string>();

// ---- Registry de imágenes -----------------------------------------------

function makeImage(offsetDays: number, tracked: boolean): RegistryImage {
  const d = new Date(Date.now() - offsetDays * DAY);
  const stamp = `${d.toISOString().slice(0, 10).replace(/-/g, "")}-${String(d.getUTCHours()).padStart(2, "0")}${String(d.getUTCMinutes()).padStart(2, "0")}`;
  const pusherId = pick(humanDevIds);
  const pusher = devById(pusherId)!;
  return {
    tag: stamp,
    digest: tracked ? `sha256:${fakeSha()}${fakeSha().slice(0, 24)}` : null,
    size_bytes: int(40, 260) * 1024 * 1024,
    media_type: "application/vnd.oci.image.manifest.v1+json",
    pushed_at: tracked ? d.toISOString() : null,
    pushed_by: tracked
      ? {
          id: pusher.id,
          name: pusher.name,
          email: pusher.email,
          username: pusher.email.split("@")[0],
        }
      : null,
    tracked,
  };
}

export const registryRepos: RegistryReposItem[] = frontendProjects.map((fp) => ({
  fp_slug: fp.slug,
  name: fp.name,
  repos: [
    {
      repo: `${fp.slug}_web`,
      images: Array.from({ length: int(4, 9) }, (_, i) => makeImage(i * int(1, 6), i < 6)),
    },
    ...(chance(0.4)
      ? [
          {
            repo: `${fp.slug}_smoketest`,
            images: Array.from({ length: int(1, 3) }, (_, i) => makeImage(i * 5, true)),
          },
        ]
      : []),
  ],
}));

// ---- Mounts de sandbox FE (GET /registry/mounts) -------------------------
//
// `current_mounted` es la SOURCE OF TRUTH de qué tag corre AHORA en el
// contenedor del FP en sandbox — a diferencia del heurístico de "último
// pushed_at" del registry, sigue siendo correcto después de un rollback
// manual (mount de un tag viejo).

const feMountSeq = makeSeq(39000);

export const registryMounts: RegistryMountsItem[] = frontendProjects.map((fp) => {
  const webRepo = registryRepos.find((r) => r.fp_slug === fp.slug)!.repos[0];
  const rowsCount = int(1, 4);
  const rows: FeMountRequestRow[] = Array.from({ length: rowsCount }, (_, i) => {
    const image = webRepo.images[Math.min(i, webRepo.images.length - 1)];
    const d = new Date(Date.now() - i * int(1, 5) * DAY);
    const requesterId = pick(humanDevIds);
    const requester = devById(requesterId)!;
    return {
      id: feMountSeq(),
      fp_slug: fp.slug,
      repo: webRepo.repo,
      tag: image.tag,
      digest: image.digest,
      status: i === 0 ? "mounted" : pick(["mounted", "ignored_same_digest", "failed"]),
      trigger: chance(0.7) ? "push" : "manual",
      detail: null,
      result: null,
      requested_by: { id: requester.id, name: requester.name, email: requester.email },
      created_at: d.toISOString(),
      picked_at: new Date(d.getTime() + int(2, 20) * 1000).toISOString(),
      finished_at: new Date(d.getTime() + int(30, 120) * 1000).toISOString(),
    };
  });
  return {
    fp_slug: fp.slug,
    current_mounted: rows[0] ?? null,
    history: rows,
  };
});

export function registryMountsOf(fpSlug: string): RegistryMountsItem | undefined {
  return registryMounts.find((m) => m.fp_slug === fpSlug);
}

// ---- Promociones a producción -------------------------------------------

export const promotions = new Map<string, Promotion[]>();
export const remoteMounts = new Map<number, RemoteMount>();

function makeRemoteMount(fpSlug: string, tag: string, offsetMs: number): RemoteMount {
  const id = remoteMountSeq();
  const status = pick(["success", "success", "success", "failed", "running"] as const);
  const mount: RemoteMount = {
    id,
    fp_slug: fpSlug,
    image_repo: `${fpSlug}_web`,
    tag,
    image_ref: `registry.local/${fpSlug}_web:${tag}`,
    container_name: fpSlug,
    host_port: 8000 + int(1, 99),
    sbx: "false",
    status,
    requested_by: devById(pick(humanDevIds))!.email,
    source_ip: "10.0.0.12",
    started_at: isoAt(offsetMs),
    finished_at: status === "running" ? null : isoAt(offsetMs + int(20, 180) * 1000),
    error_message: status === "failed" ? "docker pull: manifest unknown" : null,
    created_at: isoAt(offsetMs - 2000),
  };
  remoteMounts.set(id, mount);
  return mount;
}

for (const fp of frontendProjects) {
  const repo = registryRepos.find((r) => r.fp_slug === fp.slug)!;
  const tags = repo.repos[0].images.map((im) => im.tag);
  const history: Promotion[] = tags.slice(0, int(2, 5)).map((tag, i) => {
    const offset = -(i + 1) * int(2, 12) * DAY;
    const remote = makeRemoteMount(fp.slug, tag, offset);
    const requesterId = pick(humanDevIds);
    const requester = devById(requesterId)!;
    return {
      id: promotionSeq(),
      fp_slug: fp.slug,
      repo: `${fp.slug}_web`,
      tag,
      status: remote.status === "failed" ? "failed" : remote.status === "running" ? "requested" : "success",
      detail: remote.status === "failed" ? "El host remoto rechazó el pull." : null,
      remote_mount_id: remote.id,
      last_event_id: chance(0.6) ? `evt_${int(100000, 999999)}` : null,
      requested_by: { id: requester.id, name: requester.name, email: requester.email },
      created_at: isoAt(offset),
    } satisfies Promotion;
  });
  promotions.set(fp.slug, history);
}

export function promotionsOf(slug: string): Promotion[] {
  return promotions.get(slug) ?? [];
}

/** Steps del mount remoto — se generan por demanda y quedan cacheados. */
export const mountSteps = new Map<number, Array<{
  id: number;
  mount_id: number;
  seq: number;
  name: "docker pull" | "docker rm -f (old)" | "docker run (new)";
  command: string;
  status: "pending" | "running" | "success" | "failed";
  exit_code: number | null;
  started_at: string | null;
  finished_at: string | null;
  stdout_path: string;
  stderr_path: string;
  stdout_bytes: number;
  stderr_bytes: number;
}>>();

// ---- Builds de backend ---------------------------------------------------

const BUILD_STATUSES = ["success", "success", "running", "failed", "partial_failure", "pending"] as const;

function makeBuild(slug: string, i: number): BuildRequest {
  const status = BUILD_STATUSES[i % BUILD_STATUSES.length];
  const d = new Date(Date.now() - i * int(1, 8) * DAY);
  const version = `${d.toISOString().slice(0, 10)}t${String(d.getUTCHours()).padStart(2, "0")}${String(d.getUTCMinutes()).padStart(2, "0")}`;
  const done = status === "success" || status === "partial_failure" || status === "failed";
  const running = status === "running";
  const requesterId = pick(humanDevIds);
  const requester = devById(requesterId)!;
  const pickedAt = new Date(d.getTime() + int(1, 30) * 1000);
  const finishedAt = new Date(pickedAt.getTime() + int(20, 180) * 1000);
  return {
    id: buildSeq(),
    service_slug: slug,
    git_ref: chance(0.7) ? "latest" : `v${int(1, 9)}.${int(0, 9)}.${int(0, 9)}`,
    status,
    detail: status === "failed" ? "El build de un componente devolvió exit code 1." : null,
    result: done
      ? {
          version,
          sha: fakeSha(),
          components: ["gunicorn", "celery_worker", "daphne"].map((c) => ({
            service: c,
            status: status === "partial_failure" && c === "daphne" ? "failed" : status === "failed" ? "failed" : "pushed",
            tag: version,
            error: status !== "success" && c === "daphne" ? "push rechazado por el registry" : undefined,
            pruned: [`${slug}_${c}:old`],
          })),
        }
      : null,
    requested_by: chance(0.85) ? { id: requester.id, name: requester.name, email: requester.email } : null,
    created_at: d.toISOString(),
    picked_at: done || running ? pickedAt.toISOString() : null,
    finished_at: done ? finishedAt.toISOString() : null,
  };
}

export const builds = new Map<string, BuildRequest[]>();

for (const slug of serviceSlugs) {
  builds.set(slug, Array.from({ length: int(2, 6) }, (_, i) => makeBuild(slug, i)));
}

export function buildsOf(slug: string): BuildRequest[] {
  return builds.get(slug) ?? [];
}

// ---- Deploys de backend a producción ------------------------------------

const DEPLOY_STATUSES = ["success", "success", "running", "failed", "requested"] as const;

export const beDeploys = new Map<string, BeDeployRequest[]>();

for (const slug of serviceSlugs) {
  const history = Array.from({ length: int(1, 4) }, (_, i) => {
    const status = DEPLOY_STATUSES[i % DEPLOY_STATUSES.length];
    const requesterId = pick(humanDevIds);
    const requester = devById(requesterId)!;
    const d = new Date(Date.now() - i * int(2, 14) * DAY);
    return {
      id: beDeploySeq(),
      service_slug: slug,
      project: services.find((s) => s.slug === slug)?.name ?? slug,
      version: `${d.toISOString().slice(0, 10)}t${String(d.getUTCHours()).padStart(2, "0")}00`,
      status,
      remote_deploy_id: status === "requested" ? null : int(100, 999),
      last_event_id: chance(0.5) ? `evt_${int(100000, 999999)}` : null,
      detail: status === "failed" ? "compose up devolvió exit code 1" : null,
      requested_by: { id: requester.id, name: requester.name, email: requester.email },
      created_at: d.toISOString(),
    } satisfies BeDeployRequest;
  });
  beDeploys.set(slug, history);
}

export function deploysOf(slug: string): BeDeployRequest[] {
  return beDeploys.get(slug) ?? [];
}

// ---- Tokens de registry --------------------------------------------------

export const registryTokens: RegistryToken[] = [
  {
    id: registryTokenSeq(),
    label: "notebook personal",
    revoked: false,
    created_at: isoAgo(40 * DAY),
    last_used_at: isoAgo(2 * DAY),
  },
  {
    id: registryTokenSeq(),
    label: "CI del sandbox",
    revoked: false,
    created_at: isoAgo(120 * DAY),
    last_used_at: isoAgo(6 * HOUR),
  },
  {
    id: registryTokenSeq(),
    label: "token viejo",
    revoked: true,
    created_at: isoAgo(300 * DAY),
    last_used_at: isoAgo(210 * DAY),
  },
];

// ---- FE mounts en sandbox (fe_mount_request) -----------------------------
//
// Historial de "qué imagen corre AHORA en el contenedor del FP en sandbox".
// `current_mounted` es la fuente de verdad (no el heurístico de "última
// pusheada") — lo alimentan tanto la semilla acá abajo como el propio
// `POST /api/management/registry/mount`.

export const sandboxMounts = new Map<string, FeMountRequestRow[]>();

for (const fp of frontendProjects) {
  const repo = registryRepos.find((r) => r.fp_slug === fp.slug);
  const webRepo = repo?.repos.find((r) => r.repo === `${fp.slug}_web`);
  const trackedImages = (webRepo?.images ?? []).filter((im) => im.tracked);
  const history: FeMountRequestRow[] = trackedImages.slice(0, int(1, 3)).map((im, i) => {
    const d = new Date(im.pushed_at ?? isoAgo(i * DAY));
    return {
      id: remoteMountSeq(),
      fp_slug: fp.slug,
      repo: `${fp.slug}_web`,
      tag: im.tag,
      digest: im.digest,
      status: i === 0 ? "mounted" : "mounted",
      trigger: chance(0.7) ? "push" : "manual",
      detail: null,
      result: null,
      requested_by: im.pushed_by
        ? { id: im.pushed_by.id, name: im.pushed_by.name, email: im.pushed_by.email }
        : { id: CURRENT_DEV_ID, name: devById(CURRENT_DEV_ID)!.name, email: devById(CURRENT_DEV_ID)!.email },
      created_at: d.toISOString(),
      picked_at: d.toISOString(),
      finished_at: d.toISOString(),
    };
  });
  sandboxMounts.set(fp.slug, history);
}

export function sandboxMountsOf(fpSlug: string): FeMountRequestRow[] {
  return sandboxMounts.get(fpSlug) ?? [];
}

// ---- Operativa BE (sprint 128, plan #2528) -------------------------------
//
// prod-status / migrations (live + history) / exec, todo scoped por
// `service_slug`. `beProdRemote` es el estado "vivo" simulado del hook de
// `.1`; `migrationSnapshots` y `commandsBySlug` son historiales locales que
// las mutations van empujando.

export const commandSeq = makeSeq(37000);
export const migrationSnapshotSeq = makeSeq(38000);

const MIGRATE_MODES = ["off", "allowlist", "generic", "full"] as const;

export const beProdRemote = new Map<string, {
  project: string;
  dir: string;
  current_version: string | null;
  auto_migrate: boolean;
  migrate_mode: typeof MIGRATE_MODES[number];
  dirty_apps: string[];
  pending: Record<string, string[]>;
}>();

for (const slug of serviceSlugs) {
  const service = services.find((s) => s.slug === slug)!;
  const lastDeploy = deploysOf(slug).find((d) => d.status === "success");
  const dirty = chance(0.3) ? ["orders", "billing"].slice(0, int(1, 2)) : [];
  beProdRemote.set(slug, {
    project: service.name,
    dir: `/srv/${slug}`,
    current_version: lastDeploy?.version ?? null,
    auto_migrate: chance(0.6),
    migrate_mode: pick(MIGRATE_MODES),
    dirty_apps: dirty,
    pending: Object.fromEntries(
      dirty.map((app) => [app, [`00${int(1, 9)}_auto_${app}`]]),
    ),
  });
}

export const migrationSnapshots = new Map<string, MigrationSnapshot[]>();

for (const slug of serviceSlugs) {
  const remote = beProdRemote.get(slug)!;
  const rows: MigrationSnapshot[] = Array.from({ length: int(2, 5) }, (_, i) => {
    const d = new Date(Date.now() - i * int(1, 6) * DAY);
    const phase: "detect" | "apply" = chance(0.5) ? "apply" : "detect";
    const dirty = i === 0 ? remote.dirty_apps : (chance(0.3) ? ["orders"] : []);
    return {
      id: migrationSnapshotSeq(),
      project: remote.project,
      deploy_id: chance(0.5) ? int(1, 999) : null,
      phase,
      version: remote.current_version,
      mode: remote.migrate_mode,
      ok: dirty.length === 0,
      conflicts: {},
      dirty_apps: dirty,
      pending: Object.fromEntries(dirty.map((app) => [app, [`00${int(1, 9)}_auto_${app}`]])),
      applied_now: phase === "apply" ? dirty : [],
      error: null,
      created_at: d.toISOString(),
    };
  });
  migrationSnapshots.set(slug, rows);
}

export function migrationsHistoryOf(slug: string): MigrationSnapshot[] {
  return migrationSnapshots.get(slug) ?? [];
}

export const commandsBySlug = new Map<string, CommandRequest[]>();

const COMMAND_PRESETS = ["clearsessions", "sync_catalog", "check", "collectstatic"];

for (const slug of serviceSlugs) {
  if (!chance(0.5)) {
    commandsBySlug.set(slug, []);
    continue;
  }
  const service = services.find((s) => s.slug === slug)!;
  const rows: CommandRequest[] = Array.from({ length: int(1, 3) }, (_, i) => {
    const d = new Date(Date.now() - i * int(1, 10) * DAY);
    const requesterId = pick(humanDevIds);
    const requester = devById(requesterId)!;
    const status = i === 0 ? pick(["success", "success", "failed"] as const) : "success";
    return {
      id: commandSeq(),
      service_slug: slug,
      project: service.name,
      command: pick(COMMAND_PRESETS),
      args: [],
      status,
      detail: status === "failed" ? "exit code 1" : null,
      remote_deploy_id: int(100, 999),
      requested_by: { id: requester.id, name: requester.name, email: requester.email },
      created_at: d.toISOString(),
    };
  });
  commandsBySlug.set(slug, rows);
}

export function commandsOf(slug: string): CommandRequest[] {
  return commandsBySlug.get(slug) ?? [];
}

// ---- Branches del repo (contrato v2 mount-server, directive #2436) ------
//
// Derivadas de los worktrees + commits ya generados: cada worktree existente
// aporta una branch local "checked out"; sumamos un par de branches remotas
// sueltas (sin worktree) para que el selector tenga variedad.

const EXTRA_REMOTE_BRANCHES = ["hotfix-timeouts", "chore-deps-bump"];

export function branchesOf(slug: string): ServiceBranch[] {
  const worktrees = worktreesOf(slug);
  const fromWorktrees: ServiceBranch[] = worktrees
    .filter((w) => w.branch)
    .map((w) => {
      const commits = commitsOf(slug, w.label);
      const head = commits[0];
      return {
        name: w.branch!,
        kind: "local",
        commits: commits.length,
        head: {
          short: head?.short ?? fakeSha().slice(0, 7),
          subject: head?.subject ?? "sin commits",
          author_name: head?.author_name ?? "—",
          at: head?.at ?? isoAgo(DAY),
          in_remote: chance(0.85),
        },
        upstream: `origin/${w.branch}`,
        ahead: int(0, 3),
        behind: int(0, 2),
        upstream_gone: false,
        is_current: w.label === (mounts.get(slug)?.applied_label ?? "canonical"),
        checked_out_in: w.label,
        checked_out_path: `/srv/worktrees/${slug}/${w.label}`,
      } satisfies ServiceBranch;
    });

  const extra: ServiceBranch[] = EXTRA_REMOTE_BRANCHES.map((name) => ({
    name,
    kind: "remote",
    commits: int(3, 40),
    head: {
      short: fakeSha().slice(0, 7),
      subject: pick(COMMIT_SUBJECTS),
      author_name: devById(pick(humanDevIds))!.name,
      at: isoAgo(int(2, 30) * DAY),
      in_remote: true,
    },
    upstream: null,
    ahead: null,
    behind: null,
    upstream_gone: false,
    is_current: false,
    checked_out_in: null,
    checked_out_path: null,
  }));

  return [...fromWorktrees, ...extra];
}

export { fpSlugs, rng };
