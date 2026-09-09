import assert from "node:assert/strict";
import {
  CANONICAL_WORKTREE_LABEL,
  type BeDeploysListItem,
  type BuildRequest,
  type MountRecentCommitsResponse,
  type MountState,
  type WorktreeGitStatusResponse,
} from "../../../../../api/types";
import { buildBeLayeredModel } from "./useBeLayeredModel";

type Case = { name: string; run: () => void };
const cases: Case[] = [];
const test = (name: string, run: () => void) => cases.push({ name, run });

// ─── Helpers de fixture ───

function build(
  overrides: Partial<BuildRequest> & {
    id: number;
    git_ref: string;
    resultSha?: string | null;
    resultVersion?: string | null;
    builtFromSha?: string | null;
  },
): BuildRequest {
  const {
    resultSha = null,
    resultVersion = null,
    builtFromSha,
    ...rest
  } = overrides;
  return {
    service_slug: "svc",
    status: "success",
    detail: null,
    created_at: "2026-07-01T00:00:00Z",
    result:
      resultSha || resultVersion
        ? {
          sha: resultSha ?? "",
          version: resultVersion ?? "",
          components: [],
          built_from_sha: builtFromSha ?? null,
          built_from_ref: null,
        }
        : null,
    ...rest,
  };
}

function deploysWith(history: BeDeploysListItem["history"]): BeDeploysListItem {
  return {
    service_slug: "svc",
    last: history[0] ?? null,
    history,
  };
}

// ─── Casos ───

test("input vacío → modelo bien formado (todo vacío)", () => {
  const m = buildBeLayeredModel({ mount: null, builds: [], deploys: null });
  assert.deepEqual(m.worktrees, []);
  assert.equal(m.lease.held, false);
  assert.equal(m.lease.pointsTo, null);
  assert.deepEqual(m.registry, []);
  assert.equal(m.registryOrphanCount, 0);
  assert.equal(m.prod.currentDeploy, null);
  assert.equal(m.prod.runningImage, null);
  assert.equal(m.canonicalRef, null);
  assert.equal(m.canonicalSha, null);
});

test("1 canonical aplicado + 3 builds success + 1 deploy prod → running join OK", () => {
  const CANON_SHA = "aaaaaaa1111111111111111111111111aaaaaaaa";
  const mount: MountState = {
    service_slug: "svc",
    applied_label: CANONICAL_WORKTREE_LABEL,
    worktrees: [
      {
        label: CANONICAL_WORKTREE_LABEL,
        kind: "canonical",
        branch: "main",
        git: {
          ref: "main",
          head_sha: CANON_SHA,
          head_short: CANON_SHA.slice(0, 7),
          head_subject: "canonical HEAD",
          head_author: "Dev",
          head_author_email: "dev@x",
          head_at: "2026-07-15T12:00:00Z",
          dirty: false,
        },
      },
    ],
    queue: [],
    lease: {
      held: false,
      held_by_me: false,
      held_by_kind: "free",
      held_by_dev_id: null,
      held_label: null,
      held_until: null,
      expires_in_sec: null,
      expired: false,
    },
  };
  const builds: BuildRequest[] = [
    build({
      id: 1,
      git_ref: "main",
      resultSha: CANON_SHA,
      resultVersion: "2026-07-15t1200",
      builtFromSha: CANON_SHA,
      created_at: "2026-07-15T12:05:00Z",
    }),
    build({
      id: 2,
      git_ref: "main",
      resultSha: "b".repeat(40),
      resultVersion: "2026-07-14t1000",
      builtFromSha: "b".repeat(40),
      created_at: "2026-07-14T10:05:00Z",
    }),
    build({
      id: 3,
      git_ref: "latest",
      resultSha: "c".repeat(40),
      resultVersion: "2026-07-13t0900",
      builtFromSha: "c".repeat(40),
      created_at: "2026-07-13T09:05:00Z",
    }),
  ];
  const deploys = deploysWith([
    {
      id: 100,
      service_slug: "svc",
      project: "svc",
      version: "2026-07-15t1200",
      status: "success",
      remote_deploy_id: 1,
      last_event_id: null,
      requested_by: { id: 1, name: "d", email: "d@x" },
      created_at: "2026-07-15T12:10:00Z",
    },
  ]);

  const m = buildBeLayeredModel({ mount, builds, deploys });
  assert.equal(m.worktrees.length, 1);
  assert.equal(m.worktrees[0].isCanonical, true);
  assert.equal(m.worktrees[0].isApplied, true);
  assert.equal(m.canonicalRef, "main");
  assert.equal(m.canonicalSha, CANON_SHA);
  // 3 builds válidos: builds[0] matchea canonical por builtFromSha; builds[1]
  // y builds[2] no matchean ningún wt → orphans (filtrados del registry por
  // default).
  assert.equal(m.registry.length, 1);
  assert.equal(m.registry[0].isRunningInSbx, true);
  assert.equal(m.registry[0].isRunningInProd, true);
  assert.equal(m.registryOrphanCount, 2);
  assert.equal(m.prod.currentVersion, "2026-07-15t1200");
  assert.equal(m.prod.runningImage?.build.id, 1);
});

test("2 worktrees + build orphan + builtFromSha sin match → isOrphan=true, originWorktreeLabel=null", () => {
  const CANON_SHA = "1".repeat(40);
  const LEASE_SHA = "2".repeat(40);
  const ORPHAN_SHA = "9".repeat(40);
  const mount: MountState = {
    service_slug: "svc",
    applied_label: "wt-42",
    worktrees: [
      {
        label: CANONICAL_WORKTREE_LABEL,
        kind: "canonical",
        branch: "main",
        git: {
          ref: "main",
          head_sha: CANON_SHA,
          head_short: CANON_SHA.slice(0, 7),
          head_subject: "canonical",
          head_author: "Dev",
          head_author_email: null,
          head_at: "2026-07-10T10:00:00Z",
          dirty: false,
        },
      },
      {
        label: "wt-42",
        kind: "lease",
        branch: "feat/x",
        git: {
          ref: "feat/x",
          head_sha: LEASE_SHA,
          head_short: LEASE_SHA.slice(0, 7),
          head_subject: "lease",
          head_author: "Dev",
          head_author_email: null,
          head_at: "2026-07-14T14:00:00Z",
          dirty: true,
        },
      },
    ],
    queue: [],
  };
  const builds: BuildRequest[] = [
    build({
      id: 10,
      git_ref: "feat/x",
      resultSha: LEASE_SHA,
      resultVersion: "v-lease",
      builtFromSha: LEASE_SHA,
      created_at: "2026-07-14T14:10:00Z",
    }),
    build({
      id: 11,
      git_ref: "hotfix/y",
      resultSha: ORPHAN_SHA,
      resultVersion: "v-orphan",
      builtFromSha: ORPHAN_SHA,
      created_at: "2026-07-01T00:00:00Z",
    }),
  ];

  const m = buildBeLayeredModel({ mount, builds, deploys: null });
  assert.equal(m.worktrees.length, 2);
  // Sort: canonical primero.
  assert.equal(m.worktrees[0].isCanonical, true);
  assert.equal(m.worktrees[1].label, "wt-42");
  assert.equal(m.worktrees[1].isApplied, true);
  assert.equal(m.registry.length, 1);
  assert.equal(m.registry[0].build.id, 10);
  assert.equal(m.registry[0].originWorktreeLabel, "wt-42");
  assert.equal(m.registry[0].isRunningInSbx, true);
  assert.equal(m.registryOrphanCount, 1);
});

test("lease held=false → pointsTo=null", () => {
  const m = buildBeLayeredModel({
    mount: {
      service_slug: "svc",
      applied_label: CANONICAL_WORKTREE_LABEL,
      worktrees: [],
      queue: [],
      lease: {
        held: false,
        held_by_me: false,
        held_by_kind: "free",
        held_by_dev_id: null,
        held_label: null,
        held_until: null,
        expires_in_sec: null,
        expired: false,
      },
    },
    builds: [],
    deploys: null,
  });
  assert.equal(m.lease.held, false);
  assert.equal(m.lease.pointsTo, null);
  assert.equal(m.lease.heldLabel, null);
});

test("alias git_ref='latest' → resuelve a canonical (build queda asociado al wt canonical)", () => {
  const CANON_SHA = "a".repeat(40);
  const mount: MountState = {
    service_slug: "svc",
    applied_label: CANONICAL_WORKTREE_LABEL,
    worktrees: [
      {
        label: CANONICAL_WORKTREE_LABEL,
        kind: "canonical",
        branch: "main",
        git: {
          ref: "main",
          head_sha: CANON_SHA,
          head_short: CANON_SHA.slice(0, 7),
          head_subject: "canonical",
          head_author: "d",
          head_author_email: null,
          head_at: "2026-07-01T00:00:00Z",
          dirty: false,
        },
      },
    ],
    queue: [],
  };
  const builds: BuildRequest[] = [
    build({
      id: 20,
      git_ref: "latest",
      resultSha: CANON_SHA,
      resultVersion: "v1",
      builtFromSha: CANON_SHA,
    }),
    // Sin built_from_sha: cae al fallback ref-based join (alias latest→main).
    build({
      id: 21,
      git_ref: "latest",
      resultSha: null,
      resultVersion: null,
      builtFromSha: null,
    }),
  ];
  const m = buildBeLayeredModel({ mount, builds, deploys: null });
  const canonWt = m.worktrees.find((w) => w.isCanonical);
  assert.ok(canonWt);
  // Build #20 join por SHA; #21 join por alias ref='latest' → canonical.
  const ids = canonWt.builds.map((b) => b.id).sort();
  assert.deepEqual(ids, [20, 21]);
});

test("enriquecimiento con worktreeGitByLabel llena commits + ahead/behind", () => {
  const CANON_SHA = "a".repeat(40);
  const mount: MountState = {
    service_slug: "svc",
    applied_label: CANONICAL_WORKTREE_LABEL,
    worktrees: [
      {
        label: CANONICAL_WORKTREE_LABEL,
        kind: "canonical",
        branch: "main",
        git: {
          ref: "main",
          head_sha: CANON_SHA,
          head_short: CANON_SHA.slice(0, 7),
          head_subject: "s",
          head_author: "d",
          head_author_email: null,
          head_at: "2026-07-01T00:00:00Z",
          dirty: false,
        },
      },
    ],
    queue: [],
  };
  const wtGitMap = new Map<string, WorktreeGitStatusResponse>([
    [
      CANONICAL_WORKTREE_LABEL,
      {
        service_slug: "svc",
        worktree: CANONICAL_WORKTREE_LABEL,
        branch: "main",
        head: { short: CANON_SHA.slice(0, 7), in_remote: true },
        dirty: false,
        ahead: 2,
        behind: 5,
        log: [
          {
            sha: CANON_SHA,
            short: CANON_SHA.slice(0, 7),
            subject: "commit A",
            author_name: "Dev",
            author_email: "d@x",
            at: "2026-07-01T00:00:00Z",
            parents: [],
            linked_plan_ref: { id: 42, kind: "plan", title: "Plan 42" },
          },
        ],
      },
    ],
  ]);
  const m = buildBeLayeredModel({
    mount,
    builds: [],
    deploys: null,
    worktreeGitByLabel: wtGitMap,
  });
  const canon = m.worktrees[0];
  assert.equal(canon.ahead, 2);
  assert.equal(canon.behind, 5);
  assert.equal(canon.commitsSource, "worktree_git");
  assert.equal(canon.commits.length, 1);
  assert.equal(canon.commits[0].linkedPlanRef?.id, 42);
});

test("fallback a recentCommitsByLabel cuando worktreeGitByLabel no responde", () => {
  const CANON_SHA = "a".repeat(40);
  const mount: MountState = {
    service_slug: "svc",
    applied_label: CANONICAL_WORKTREE_LABEL,
    worktrees: [
      {
        label: CANONICAL_WORKTREE_LABEL,
        kind: "canonical",
        branch: "main",
        git: null,
      },
    ],
    queue: [],
  };
  const recentMap = new Map<string, MountRecentCommitsResponse>([
    [
      CANONICAL_WORKTREE_LABEL,
      {
        service_slug: "svc",
        worktree: CANONICAL_WORKTREE_LABEL,
        ref: "main",
        commits: [
          {
            sha: CANON_SHA,
            short: CANON_SHA.slice(0, 7),
            subject: "fallback commit",
            author_name: "Dev",
            author_email: "d@x",
            at: "2026-07-01T00:00:00Z",
            parents: [],
          },
        ],
      },
    ],
  ]);
  const m = buildBeLayeredModel({
    mount,
    builds: [],
    deploys: null,
    recentCommitsByLabel: recentMap,
  });
  const canon = m.worktrees[0];
  assert.equal(canon.commitsSource, "recent_commits");
  assert.equal(canon.commits.length, 1);
  assert.equal(canon.commits[0].subject, "fallback commit");
});

test("mount.worktrees=[] pero applied_label!=canonical → sintetiza card con appliedGit", () => {
  const APPLIED_SHA = "2df9bf9635ec6714d3987f49c45562cfe22abc30";
  const CANON_HEAD = "12372f083aea4c3d6b0c8312b1d05a151393b6f3";
  const mount: MountState = {
    service_slug: "gotita",
    applied_label: "feature-2358",
    worktrees: [],
    queue: [],
    lease: {
      held: true,
      held_by_me: false,
      held_by_kind: "bot",
      held_by_dev_id: 29,
      held_label: "feature-2358",
      held_until: "2026-07-29T19:55:28+00:00",
      expires_in_sec: 1721,
      expired: false,
    },
  };
  const m = buildBeLayeredModel({
    mount,
    builds: [],
    deploys: null,
    appliedGit: {
      ref: "2df9bf9",
      head_sha: APPLIED_SHA,
      head_short: "2df9bf9",
      head_subject: "feat: #2358 (gotita) auto-feature",
      head_author: "auto-fixer (bot)",
      head_author_email: "autofixer@service.local",
      head_at: "2026-07-29T18:39:18+00:00",
      dirty: true,
    },
    canonicalHeadSha: CANON_HEAD,
  });
  // Debe existir: canonical (sintetizado) + feature-2358 (sintetizado).
  const labels = m.worktrees.map((w) => w.label).sort();
  assert.deepEqual(labels, [CANONICAL_WORKTREE_LABEL, "feature-2358"]);
  const applied = m.worktrees.find((w) => w.label === "feature-2358");
  assert.ok(applied, "feature-2358 card debe existir");
  assert.equal(applied.isApplied, true);
  assert.equal(applied.isCanonical, false);
  assert.equal(applied.git?.head_sha, APPLIED_SHA);
  assert.equal(applied.git?.head_subject, "feat: #2358 (gotita) auto-feature");
  assert.equal(applied.branch, "2df9bf9");
  // Lease apunta a feature-2358 → pointsTo resuelve al card sintetizado.
  assert.equal(m.lease.held, true);
  assert.equal(m.lease.pointsTo?.label, "feature-2358");
});

test("lease.held_label sin match en worktrees ni applied → sintetiza placeholder", () => {
  const mount: MountState = {
    service_slug: "svc",
    applied_label: CANONICAL_WORKTREE_LABEL,
    worktrees: [
      {
        label: CANONICAL_WORKTREE_LABEL,
        kind: "canonical",
        branch: "main",
        git: {
          ref: "main",
          head_sha: "a".repeat(40),
          head_short: "aaaaaaa",
          head_subject: "s",
          head_author: "d",
          head_author_email: null,
          head_at: "2026-07-01T00:00:00Z",
          dirty: false,
        },
      },
    ],
    queue: [],
    lease: {
      held: true,
      held_by_me: false,
      held_by_kind: "dev",
      held_by_dev_id: 7,
      held_label: "wt-pending",
      held_until: "2026-07-30T00:00:00Z",
      expires_in_sec: 3600,
      expired: false,
    },
  };
  const m = buildBeLayeredModel({ mount, builds: [], deploys: null });
  const labels = m.worktrees.map((w) => w.label).sort();
  assert.deepEqual(labels, [CANONICAL_WORKTREE_LABEL, "wt-pending"]);
  assert.equal(m.lease.pointsTo?.label, "wt-pending");
});

// ─── Join short ↔ full (#2387 Fase 1) ───
//
// `build.result.sha` llega con **7 chars** y `git.head_sha` con 40: el join
// por igualdad estricta nunca matcheaba (columna Origen siempre "sin match",
// badge "corre en Sandbox" nunca prendido, `runningCommit` null). Ver
// `lib/shaMatch.ts`.

test("join por prefijo: result.sha corto (7) matchea el head_sha completo (40)", () => {
  const HEAD = "a".repeat(40);
  const mount: MountState = {
    service_slug: "svc",
    applied_label: CANONICAL_WORKTREE_LABEL,
    worktrees: [
      {
        label: CANONICAL_WORKTREE_LABEL,
        kind: "canonical",
        branch: "main",
        git: {
          ref: "main",
          head_sha: HEAD,
          head_short: HEAD.slice(0, 7),
          head_subject: "canonical HEAD",
          head_author: "Dev",
          head_author_email: null,
          head_at: "2026-07-20T09:00:00Z",
          dirty: false,
        },
      },
    ],
    queue: [],
  };
  const m = buildBeLayeredModel({
    mount,
    // Sin `built_from_sha` — el caso real hoy (33/33 builds lo traen null).
    builds: [
      build({
        id: 1,
        git_ref: "main",
        resultSha: HEAD.slice(0, 7),
        resultVersion: "2026-07-20t1000",
      }),
    ],
    deploys: null,
  });
  assert.equal(m.registry.length, 1, "no debe quedar huérfano");
  assert.equal(m.registry[0].originWorktreeLabel, CANONICAL_WORKTREE_LABEL);
  assert.equal(m.registry[0].isRunningInSbx, true);
  assert.equal(m.registryOrphanCount, 0);
  assert.equal(m.appliedLabel, CANONICAL_WORKTREE_LABEL);
  assert.equal(m.appliedSha, HEAD);
});

test("join por prefijo: SHA de menos de 7 chars NO matchea (sin falsos positivos)", () => {
  const HEAD = "a".repeat(40);
  const m = buildBeLayeredModel({
    mount: {
      service_slug: "svc",
      applied_label: CANONICAL_WORKTREE_LABEL,
      worktrees: [
        {
          label: CANONICAL_WORKTREE_LABEL,
          kind: "canonical",
          branch: "otra-rama",
          git: {
            ref: "otra-rama",
            head_sha: HEAD,
            head_short: HEAD.slice(0, 7),
            head_subject: "s",
            head_author: "d",
            head_author_email: null,
            head_at: "2026-07-20T09:00:00Z",
            dirty: false,
          },
        },
      ],
      queue: [],
    },
    builds: [
      build({ id: 1, git_ref: "hotfix/y", resultSha: "aaa", resultVersion: "v1" }),
    ],
    deploys: null,
  });
  assert.equal(m.registry.length, 0);
  assert.equal(m.registryOrphanCount, 1);
  assert.equal(m.registry.length + m.registryOrphans.length, 1);
  assert.equal(m.registryOrphans[0].isRunningInSbx, false);
});

test("join por prefijo: runningCommit sale del log y guarda el SHA completo", () => {
  const HEAD = "a".repeat(40);
  const OLDER = "b".repeat(40);
  const mount: MountState = {
    service_slug: "svc",
    applied_label: CANONICAL_WORKTREE_LABEL,
    worktrees: [
      {
        label: CANONICAL_WORKTREE_LABEL,
        kind: "canonical",
        branch: "main",
        git: {
          ref: "main",
          head_sha: HEAD,
          head_short: HEAD.slice(0, 7),
          head_subject: "canonical HEAD",
          head_author: "Dev",
          head_author_email: null,
          head_at: "2026-07-20T09:00:00Z",
          dirty: false,
        },
      },
    ],
    queue: [],
  };
  const wtGitMap = new Map<string, WorktreeGitStatusResponse>([
    [
      CANONICAL_WORKTREE_LABEL,
      {
        service_slug: "svc",
        worktree: CANONICAL_WORKTREE_LABEL,
        branch: "main",
        head: { short: HEAD.slice(0, 7), in_remote: true },
        dirty: false,
        ahead: 0,
        behind: 0,
        log: [HEAD, OLDER].map((s) => ({
          sha: s,
          short: s.slice(0, 7),
          subject: `commit ${s.slice(0, 4)}`,
          author_name: "Dev",
          author_email: "d@x",
          at: "2026-07-20T09:00:00Z",
          parents: [],
        })),
      },
    ],
  ]);
  const m = buildBeLayeredModel({
    mount,
    builds: [
      build({
        id: 1,
        git_ref: "main",
        resultSha: HEAD.slice(0, 7),
        resultVersion: "v-run",
      }),
    ],
    deploys: deploysWith([
      {
        id: 10,
        service_slug: "svc",
        project: "svc",
        version: "v-run",
        status: "success",
        remote_deploy_id: 1,
        last_event_id: null,
        requested_by: { id: 1, name: "Dev", email: "d@x" },
        created_at: "2026-07-20T10:00:00Z",
      },
    ]),
    worktreeGitByLabel: wtGitMap,
  });
  assert.equal(m.prod.runningImage?.build.id, 1);
  assert.equal(m.prod.runningRef, "main");
  assert.equal(
    m.prod.runningCommit?.sha,
    HEAD,
    "guarda el SHA completo, no el short del build",
  );
  assert.equal(m.prod.runningCommit?.subject, `commit ${HEAD.slice(0, 4)}`);
});

// ─── Runner ───

let pass = 0;
let fail = 0;
for (const c of cases) {
  try {
    c.run();
    pass++;
    console.log(`  ok  ${c.name}`);
  } catch (err) {
    fail++;
    console.log(`  FAIL  ${c.name}`);
    console.log(`         ${err instanceof Error ? err.message : String(err)}`);
    if (err instanceof Error && err.stack) console.log(err.stack);
  }
}
console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
