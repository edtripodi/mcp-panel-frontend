import assert from "node:assert/strict";
import {
  CANONICAL_WORKTREE_LABEL,
  type BeDeployRequest,
  type BeDeploysListItem,
  type BuildRequest,
  type MountState,
  type WorktreeGitStatusResponse,
} from "../../../../../api/types";
import {
  ORPHAN_DEPLOYS_LABEL,
  ORPHAN_IMAGES_LABEL,
  type MatrixRow,
} from "../../../types/beCommitMatrix";
import { buildBeCommitMatrix, buildMatrixRowBlocks } from "./useBeCommitMatrix";
import { buildBeLayeredModel } from "./useBeLayeredModel";

type Case = { name: string; run: () => void };
const cases: Case[] = [];
const test = (name: string, run: () => void) => cases.push({ name, run });

// ─── Helpers de fixture ───
//
// Los SHAs son de 40 chars como los emite git; los `result.sha` de los builds
// son de 7 (short) — es el shape real que devuelve `be_build_status`, y la
// razón de ser del join por prefijo.

const sha = (seed: string) => seed.repeat(40).slice(0, 40);
const short = (seed: string) => sha(seed).slice(0, 7);

function build(o: {
  id: number;
  git_ref?: string;
  status?: BuildRequest["status"];
  /** Short SHA (7) del commit source — como llega del BE. */
  resultSha?: string | null;
  resultVersion?: string | null;
  builtFromSha?: string | null;
  created_at?: string;
}): BuildRequest {
  const hasResult = !!(o.resultSha || o.resultVersion);
  return {
    id: o.id,
    service_slug: "svc",
    git_ref: o.git_ref ?? "main",
    status: o.status ?? "success",
    detail: null,
    created_at: o.created_at ?? "2026-07-20T10:00:00Z",
    result: hasResult
      ? {
        sha: o.resultSha ?? "",
        version: o.resultVersion ?? "",
        components: [],
        built_from_sha: o.builtFromSha ?? null,
        built_from_ref: null,
      }
      : null,
  };
}

function deploy(o: {
  id: number;
  version: string;
  status?: BeDeployRequest["status"];
  created_at?: string;
}): BeDeployRequest {
  return {
    id: o.id,
    service_slug: "svc",
    project: "svc",
    version: o.version,
    status: o.status ?? "success",
    remote_deploy_id: o.id,
    last_event_id: null,
    requested_by: { id: 1, name: "Dev", email: "d@x" },
    created_at: o.created_at ?? "2026-07-20T12:00:00Z",
  };
}

function deploysWith(history: BeDeployRequest[]): BeDeploysListItem {
  return { service_slug: "svc", last: history[0] ?? null, history };
}

function gitStatus(o: {
  label: string;
  branch: string;
  head: string;
  ahead?: number;
  behind?: number;
  /** SHAs completos, del más nuevo al más viejo. */
  log: string[];
  /** `parents` por SHA. Sin entrada ⇒ `[]`. Un SHA con 2+ padres es un merge. */
  parents?: Map<string, string[]>;
}): WorktreeGitStatusResponse {
  return {
    service_slug: "svc",
    worktree: o.label,
    branch: o.branch,
    head: { short: o.head.slice(0, 7), in_remote: true },
    dirty: false,
    ahead: o.ahead ?? 0,
    behind: o.behind ?? 0,
    log: o.log.map((s, i) => ({
      sha: s,
      short: s.slice(0, 7),
      subject: `commit ${s.slice(0, 4)}`,
      author_name: "Dev",
      author_email: "d@x",
      at: `2026-07-${String(20 - i).padStart(2, "0")}T09:00:00Z`,
      parents: o.parents?.get(s) ?? [],
      linked_plan_ref: null,
    })),
  };
}

/** Mount con canonical + N worktrees de lease. */
function mountWith(o: {
  applied: string;
  worktrees: Array<{ label: string; branch: string; head: string }>;
  leaseLabel?: string | null;
}): MountState {
  return {
    service_slug: "svc",
    applied_label: o.applied,
    worktrees: o.worktrees.map((wt) => ({
      label: wt.label,
      kind: wt.label === CANONICAL_WORKTREE_LABEL ? "canonical" : "lease",
      branch: wt.branch,
      git: {
        ref: wt.branch,
        head_sha: wt.head,
        head_short: wt.head.slice(0, 7),
        head_subject: `head de ${wt.label}`,
        head_author: "Dev",
        head_author_email: null,
        head_at: "2026-07-20T09:00:00Z",
        dirty: false,
      },
    })),
    queue: [],
    lease: {
      held: o.leaseLabel != null,
      held_by_me: false,
      held_by_kind: o.leaseLabel != null ? "dev" : "free",
      held_by_dev_id: o.leaseLabel != null ? 7 : null,
      held_label: o.leaseLabel ?? null,
      held_until: null,
      expires_in_sec: o.leaseLabel != null ? 1800 : null,
      expired: false,
    },
  };
}

// ─── Casos ───
//
// El join short↔full (el fix que habilita la col 2) se testea en
// `useBeLayeredModel.test.ts`, donde vive. Acá se asume resuelto.

test("matriz vacía → sin grupos ni tails", () => {
  const layered = buildBeLayeredModel({
    mount: null,
    builds: [],
    deploys: null,
  });
  const m = buildBeCommitMatrix(layered);
  assert.deepEqual(m.groups, []);
  assert.equal(m.commitRowCount, 0);
  assert.equal(m.orphanImageCount, 0);
  assert.equal(m.orphanDeployCount, 0);
});

test("una fila por commit, alineada con su imagen y su deploy", () => {
  const C1 = sha("1");
  const C2 = sha("2");
  const C3 = sha("3");
  const layered = buildBeLayeredModel({
    mount: mountWith({
      applied: CANONICAL_WORKTREE_LABEL,
      worktrees: [{ label: CANONICAL_WORKTREE_LABEL, branch: "main", head: C1 }],
    }),
    builds: [
      build({
        id: 1,
        resultSha: short("1"),
        resultVersion: "2026-07-23t1913",
        created_at: "2026-07-23T19:13:00Z",
      }),
      build({
        id: 2,
        resultSha: short("2"),
        resultVersion: "2026-07-21t1947",
        created_at: "2026-07-21T19:47:00Z",
      }),
    ],
    deploys: deploysWith([
      deploy({
        id: 100,
        version: "2026-07-23t1913",
        created_at: "2026-07-23T19:20:00Z",
      }),
      deploy({
        id: 99,
        version: "2026-07-21t1947",
        created_at: "2026-07-21T20:00:00Z",
      }),
    ]),
    worktreeGitByLabel: new Map([
      [
        CANONICAL_WORKTREE_LABEL,
        gitStatus({
          label: CANONICAL_WORKTREE_LABEL,
          branch: "main",
          head: C1,
          log: [C1, C2, C3],
        }),
      ],
    ]),
  });
  const m = buildBeCommitMatrix(layered);
  assert.equal(m.groups.length, 1);
  const g = m.groups[0];
  assert.equal(g.kind, "worktree");
  assert.equal(g.isCanonical, true);
  assert.equal(g.rows.length, 3);
  assert.equal(m.commitRowCount, 3);

  // Fila 1 — imagen + corre en sbx + corre en prod.
  assert.equal(g.rows[0].sha, C1);
  assert.equal(g.rows[0].sbx.state, "built");
  assert.equal(g.rows[0].sbx.version, "2026-07-23t1913");
  assert.equal(g.rows[0].sbx.isRunningInSbx, true);
  assert.equal(g.rows[0].prod.isCurrent, true);
  assert.equal(g.rows[0].prod.action, "none");

  // Fila 2 — imagen, deployada antes → volver a esta versión.
  assert.equal(g.rows[1].sbx.state, "built");
  assert.equal(g.rows[1].sbx.isRunningInSbx, false);
  assert.equal(g.rows[1].prod.isCurrent, false);
  assert.equal(g.rows[1].prod.action, "revert");
  assert.equal(g.rows[1].prod.deploys.length, 1);

  // Fila 3 — sin imagen → nada que deployar.
  assert.equal(g.rows[2].sbx.state, "none");
  assert.equal(g.rows[2].sbx.version, null);
  assert.equal(g.rows[2].prod.action, "none");
  assert.deepEqual(g.rows[2].prod.deploys, []);

  // Sin tails: todos los builds y deploys quedaron atados a una fila.
  assert.equal(m.orphanImageCount, 0);
  assert.equal(m.orphanDeployCount, 0);
});

test("imagen nunca deployada → action='deploy'", () => {
  const C1 = sha("1");
  const layered = buildBeLayeredModel({
    mount: mountWith({
      applied: CANONICAL_WORKTREE_LABEL,
      worktrees: [{ label: CANONICAL_WORKTREE_LABEL, branch: "main", head: C1 }],
    }),
    builds: [build({ id: 1, resultSha: short("1"), resultVersion: "v-nueva" })],
    deploys: deploysWith([]),
    worktreeGitByLabel: new Map([
      [
        CANONICAL_WORKTREE_LABEL,
        gitStatus({
          label: CANONICAL_WORKTREE_LABEL,
          branch: "main",
          head: C1,
          log: [C1],
        }),
      ],
    ]),
  });
  const row = buildBeCommitMatrix(layered).groups[0].rows[0];
  assert.equal(row.sbx.state, "built");
  assert.equal(row.prod.action, "deploy");
});

test("build pending disparado desde el 🔨 cae en la fila de SU commit", () => {
  const C1 = sha("1");
  const C2 = sha("2");
  const layered = buildBeLayeredModel({
    mount: mountWith({
      applied: CANONICAL_WORKTREE_LABEL,
      worktrees: [{ label: CANONICAL_WORKTREE_LABEL, branch: "main", head: C1 }],
    }),
    // `pending` ⇒ sin `result`; el único rastro del commit es el `git_ref`
    // con el que se disparó (el SHA que preseteó el modal).
    builds: [build({ id: 5, git_ref: C2, status: "pending" })],
    deploys: null,
    worktreeGitByLabel: new Map([
      [
        CANONICAL_WORKTREE_LABEL,
        gitStatus({
          label: CANONICAL_WORKTREE_LABEL,
          branch: "main",
          head: C1,
          log: [C1, C2],
        }),
      ],
    ]),
  });
  const m = buildBeCommitMatrix(layered);
  const rows = m.groups[0].rows;
  assert.equal(rows[0].sbx.state, "none");
  assert.equal(rows[1].sha, C2);
  assert.equal(rows[1].sbx.state, "pending");
  assert.equal(rows[1].sbx.latest?.id, 5);
  assert.equal(
    m.orphanImageCount,
    0,
    "no debe caer en el tail: el commit está visible",
  );
});

test("partial_failure con version → built; sin version → failed", () => {
  const C1 = sha("1");
  const C2 = sha("2");
  const layered = buildBeLayeredModel({
    mount: mountWith({
      applied: CANONICAL_WORKTREE_LABEL,
      worktrees: [{ label: CANONICAL_WORKTREE_LABEL, branch: "main", head: C1 }],
    }),
    builds: [
      build({
        id: 1,
        status: "partial_failure",
        resultSha: short("1"),
        resultVersion: "v-parcial",
      }),
      build({ id: 2, status: "partial_failure", git_ref: C2 }),
    ],
    deploys: null,
    worktreeGitByLabel: new Map([
      [
        CANONICAL_WORKTREE_LABEL,
        gitStatus({
          label: CANONICAL_WORKTREE_LABEL,
          branch: "main",
          head: C1,
          log: [C1, C2],
        }),
      ],
    ]),
  });
  const rows = buildBeCommitMatrix(layered).groups[0].rows;
  assert.equal(rows[0].sbx.state, "built");
  assert.equal(rows[0].prod.action, "deploy");
  assert.equal(rows[1].sbx.state, "failed");
  assert.equal(rows[1].prod.action, "none");
});

test("dedupe: un commit compartido aparece UNA vez, en el primer grupo", () => {
  const BASE = sha("b");
  const FEAT = sha("f");
  const layered = buildBeLayeredModel({
    mount: mountWith({
      applied: "feature-2358",
      leaseLabel: "feature-2358",
      worktrees: [
        { label: CANONICAL_WORKTREE_LABEL, branch: "main", head: BASE },
        { label: "feature-2358", branch: "feat/x", head: FEAT },
      ],
    }),
    builds: [],
    deploys: null,
    worktreeGitByLabel: new Map([
      [
        CANONICAL_WORKTREE_LABEL,
        gitStatus({
          label: CANONICAL_WORKTREE_LABEL,
          branch: "main",
          head: BASE,
          log: [BASE],
        }),
      ],
      [
        "feature-2358",
        gitStatus({
          label: "feature-2358",
          branch: "feat/x",
          head: FEAT,
          ahead: 1,
          // El log de la feature incluye el commit base (git lo lista siempre).
          log: [FEAT, BASE],
        }),
      ],
    ]),
  });
  const m = buildBeCommitMatrix(layered);
  assert.equal(m.groups[0].label, CANONICAL_WORKTREE_LABEL);
  assert.deepEqual(m.groups[0].rows.map((r) => r.sha), [BASE]);
  // La feature sólo muestra su commit nuevo — coincide con ↑1.
  assert.equal(m.groups[1].label, "feature-2358");
  assert.deepEqual(m.groups[1].rows.map((r) => r.sha), [FEAT]);
  assert.equal(m.groups[1].ahead, 1);
  assert.equal(m.commitRowCount, 2);
});

test("invariante: el commit que perdió el dedupe NO se lleva el status del ganador", () => {
  // El sandbox corre el commit BASE (canonical aplicado). BASE aparece en el
  // log de las dos ramas: gana canonical. La fila de canonical debe ser la que
  // marca "corre en sbx" — y la feature no debe heredarlo por ser el applied.
  const BASE = sha("b");
  const FEAT = sha("f");
  const layered = buildBeLayeredModel({
    mount: mountWith({
      applied: CANONICAL_WORKTREE_LABEL,
      leaseLabel: "feature-2358",
      worktrees: [
        { label: CANONICAL_WORKTREE_LABEL, branch: "main", head: BASE },
        { label: "feature-2358", branch: "feat/x", head: FEAT },
      ],
    }),
    builds: [
      build({ id: 1, resultSha: short("b"), resultVersion: "v-base" }),
    ],
    deploys: null,
    worktreeGitByLabel: new Map([
      [
        CANONICAL_WORKTREE_LABEL,
        gitStatus({
          label: CANONICAL_WORKTREE_LABEL,
          branch: "main",
          head: BASE,
          log: [BASE],
        }),
      ],
      [
        "feature-2358",
        gitStatus({
          label: "feature-2358",
          branch: "feat/x",
          head: FEAT,
          log: [FEAT, BASE],
        }),
      ],
    ]),
  });
  const m = buildBeCommitMatrix(layered);
  const canonRow = m.groups[0].rows[0];
  const featRow = m.groups[1].rows[0];
  assert.equal(canonRow.sha, BASE);
  assert.equal(canonRow.sbx.isRunningInSbx, true);
  assert.equal(canonRow.sbx.state, "built");
  assert.equal(featRow.sha, FEAT);
  assert.equal(featRow.sbx.isRunningInSbx, false);
  assert.equal(featRow.sbx.state, "none");
  // El grupo con el lease es el de la feature, no el canonical.
  assert.equal(m.groups[0].lease, null);
  assert.equal(m.groups[1].lease?.heldLabel, "feature-2358");
});

test("tail 1: imagen cuyo commit cayó fuera del log", () => {
  const C1 = sha("1");
  const GONE = sha("9");
  const layered = buildBeLayeredModel({
    mount: mountWith({
      applied: CANONICAL_WORKTREE_LABEL,
      worktrees: [{ label: CANONICAL_WORKTREE_LABEL, branch: "main", head: C1 }],
    }),
    builds: [
      build({ id: 1, resultSha: short("1"), resultVersion: "v-actual" }),
      build({
        id: 2,
        resultSha: short("9"),
        resultVersion: "v-vieja",
        created_at: "2026-06-01T10:00:00Z",
      }),
    ],
    deploys: deploysWith([]),
    worktreeGitByLabel: new Map([
      [
        CANONICAL_WORKTREE_LABEL,
        gitStatus({
          label: CANONICAL_WORKTREE_LABEL,
          branch: "main",
          head: C1,
          log: [C1],
        }),
      ],
    ]),
  });
  const m = buildBeCommitMatrix(layered);
  assert.equal(m.orphanImageCount, 1);
  const tail = m.groups.find((g) => g.kind === "orphan-images");
  assert.ok(tail, "debe existir el tail de imágenes");
  assert.equal(tail.label, ORPHAN_IMAGES_LABEL);
  assert.equal(tail.rows.length, 1);
  assert.equal(tail.rows[0].commit, null);
  assert.equal(tail.rows[0].sha, short("9"));
  assert.equal(tail.rows[0].sbx.version, "v-vieja");
  // Sigue siendo deployable — es el punto del tail group.
  assert.equal(tail.rows[0].prod.action, "deploy");
  assert.ok(GONE.startsWith(tail.rows[0].sha!));
});

test("tail 2: deploy cuya version no tiene imagen conocida", () => {
  const C1 = sha("1");
  const layered = buildBeLayeredModel({
    mount: mountWith({
      applied: CANONICAL_WORKTREE_LABEL,
      worktrees: [{ label: CANONICAL_WORKTREE_LABEL, branch: "main", head: C1 }],
    }),
    builds: [build({ id: 1, resultSha: short("1"), resultVersion: "v-conocida" })],
    deploys: deploysWith([
      deploy({ id: 50, version: "v-externa", created_at: "2026-07-25T10:00:00Z" }),
    ]),
    worktreeGitByLabel: new Map([
      [
        CANONICAL_WORKTREE_LABEL,
        gitStatus({
          label: CANONICAL_WORKTREE_LABEL,
          branch: "main",
          head: C1,
          log: [C1],
        }),
      ],
    ]),
  });
  const m = buildBeCommitMatrix(layered);
  assert.equal(m.orphanDeployCount, 1);
  const tail = m.groups.find((g) => g.kind === "orphan-deploys");
  assert.ok(tail);
  assert.equal(tail.label, ORPHAN_DEPLOYS_LABEL);
  assert.equal(tail.rows[0].prod.isCurrent, true);
  assert.equal(tail.rows[0].prod.action, "none");
  assert.equal(tail.rows[0].sbx.state, "none");
  // La fila del commit conocido NO se marca como corriendo en prod.
  assert.equal(m.groups[0].rows[0].prod.isCurrent, false);
});

test("worktree sin log cargado → grupo presente con isLoadingCommits", () => {
  const layered = buildBeLayeredModel({
    mount: mountWith({
      applied: CANONICAL_WORKTREE_LABEL,
      worktrees: [
        { label: CANONICAL_WORKTREE_LABEL, branch: "main", head: sha("a") },
      ],
    }),
    builds: [],
    deploys: null,
  });
  const m = buildBeCommitMatrix(layered);
  assert.equal(m.groups.length, 1);
  assert.equal(m.groups[0].isLoadingCommits, true);
  assert.deepEqual(m.groups[0].rows, []);
  assert.equal(m.groups[0].headShort, short("a"));
});

// ─── Agrupamiento por rama de origen (`buildMatrixRowBlocks`) ───

/** Fila mínima: sólo `key` y `branchOrigin` participan del agrupamiento. */
function blockRow(key: string, branchOrigin: string | null): MatrixRow {
  return {
    key,
    commit: null,
    sha: null,
    isMerge: false,
    branchOrigin,
    sbx: { builds: [], latest: null, state: "none", version: null, isRunningInSbx: false },
    prod: { deploys: [], isCurrent: false, lastAt: null, action: "none" },
  };
}

const blockShape = (rows: MatrixRow[]) =>
  buildMatrixRowBlocks(rows).map((b) =>
    b.kind === "trunk"
      ? `tronco[${b.rows.map((r) => r.key).join(",")}]`
      : `${b.branch}[${b.rows.map((r) => r.key).join(",")}]`,
  );

test("blocks: sin ramas de origen, un único tramo de tronco", () => {
  assert.deepEqual(
    blockShape([blockRow("a", null), blockRow("b", null)]),
    ["tronco[a,b]"],
  );
});

test("blocks: el tronco va entero primero y las ramas debajo, sin intercalar", () => {
  // Pedido del user: intercalados, los bloques de rama picaban la línea
  // principal del worktree y no se entendía a qué rama pertenecía cada commit
  // suelto. `a` y `b` no son contiguos en el log y aun así quedan juntos.
  assert.deepEqual(
    blockShape([
      blockRow("a", null),
      blockRow("f1", "feat/x"),
      blockRow("f2", "feat/x"),
      blockRow("b", null),
    ]),
    ["tronco[a,b]", "feat/x[f1,f2]"],
  );
});

test("blocks: sin commits de tronco, no se emite el bloque de tronco", () => {
  assert.deepEqual(
    blockShape([blockRow("f1", "feat/x"), blockRow("g1", "fix/y")]),
    ["feat/x[f1]", "fix/y[g1]"],
  );
});

test("blocks: una rama mergeada N veces se junta en UN bloque", () => {
  // El caso real de `boxit_v2`: `feat/reportes-whatsapp-boxit` caía en 4
  // tramos separados del log. Es la razón de ser de este agrupamiento.
  assert.deepEqual(
    blockShape([
      blockRow("a", null),
      blockRow("f1", "feat/x"),
      blockRow("b", null),
      blockRow("f2", "feat/x"),
      blockRow("c", null),
      blockRow("f3", "feat/x"),
    ]),
    ["tronco[a,b,c]", "feat/x[f1,f2,f3]"],
  );
});

test("blocks: las ramas se ordenan por PRIMERA aparición en el log", () => {
  const shape = blockShape([
    blockRow("g1", "feat/g"),
    blockRow("a", null),
    blockRow("f1", "feat/f"),
    blockRow("g2", "feat/g"),
  ]);
  // `feat/g` abrió primero, así que va antes de `feat/f` aunque su segundo
  // commit llegue después. El tronco encabeza siempre, sin importar que su
  // primer commit aparezca recién segundo en el log.
  assert.deepEqual(shape, ["tronco[a]", "feat/g[g1,g2]", "feat/f[f1]"]);
});

test("blocks: varias ramas distintas no se mezclan", () => {
  assert.deepEqual(
    blockShape([
      blockRow("f1", "feat/x"),
      blockRow("g1", "fix/y"),
      blockRow("f2", "feat/x"),
    ]),
    ["feat/x[f1,f2]", "fix/y[g1]"],
  );
});

test("blocks: partición exacta — ninguna fila se pierde ni se duplica", () => {
  const rows = [
    blockRow("a", null),
    blockRow("f1", "feat/x"),
    blockRow("b", null),
    blockRow("f2", "feat/x"),
    blockRow("g1", "fix/y"),
    blockRow("c", null),
  ];
  const flat = buildMatrixRowBlocks(rows).flatMap((b) => b.rows.map((r) => r.key));
  assert.equal(flat.length, rows.length);
  assert.deepEqual([...flat].sort(), rows.map((r) => r.key).sort());
});

test("isMerge: 2+ padres marca la fila; 1 padre o ninguno no", () => {
  const layered = buildBeLayeredModel({
    mount: mountWith({
      applied: CANONICAL_WORKTREE_LABEL,
      worktrees: [
        { label: CANONICAL_WORKTREE_LABEL, branch: "main", head: sha("1") },
      ],
    }),
    builds: [],
    deploys: null,
    worktreeGitByLabel: new Map([
      [
        CANONICAL_WORKTREE_LABEL,
        gitStatus({
          label: CANONICAL_WORKTREE_LABEL,
          branch: "main",
          head: sha("1"),
          log: [sha("1"), sha("2"), sha("3")],
          parents: new Map([
            // El merge trae la rama: 2 padres.
            [sha("1"), [sha("2"), sha("3")]],
            [sha("2"), [sha("3")]],
          ]),
        }),
      ],
    ]),
  });
  const rows = buildBeCommitMatrix(layered).groups[0].rows;
  assert.deepEqual(
    rows.map((r) => [r.key, r.isMerge]),
    [
      [sha("1").slice(0, 7), true],
      [sha("2").slice(0, 7), false],
      [sha("3").slice(0, 7), false],
    ],
  );
});

test("blocks: los grupos de la matriz exponen blocks que particionan rows", () => {
  const layered = buildBeLayeredModel({
    mount: mountWith({
      applied: CANONICAL_WORKTREE_LABEL,
      worktrees: [
        { label: CANONICAL_WORKTREE_LABEL, branch: "main", head: sha("1") },
      ],
    }),
    builds: [],
    deploys: null,
    worktreeGitByLabel: new Map([
      [
        CANONICAL_WORKTREE_LABEL,
        gitStatus({
          label: CANONICAL_WORKTREE_LABEL,
          branch: "main",
          head: sha("1"),
          log: [sha("1"), sha("2")],
        }),
      ],
    ]),
  });
  const group = buildBeCommitMatrix(layered).groups[0];
  const flat = group.blocks.flatMap((b) => b.rows);
  assert.equal(flat.length, group.rows.length);
  assert.deepEqual(flat.map((r) => r.key), group.rows.map((r) => r.key));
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
