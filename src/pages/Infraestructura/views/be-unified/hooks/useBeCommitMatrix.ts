import { useMemo } from "react";
import type { BeDeployRequest, BuildRequest } from "../../../../../api/types";
import {
  ORPHAN_DEPLOYS_LABEL,
  ORPHAN_IMAGES_LABEL,
  type BeCommitMatrix,
  type MatrixGroup,
  type MatrixProdCell,
  type MatrixRow,
  type MatrixRowBlock,
  type MatrixSbxCell,
  type ProdCellAction,
  type SbxCellState,
} from "../../../types/beCommitMatrix";
import type { BeLayeredModel } from "../../../types/beLayeredModel";
import { looksLikeSha, shaKey } from "../../../../../lib/shaMatch";
import { deriveCommitBranchOrigin } from "../../../utils/commitBranchOrigin";

/** Proyección commit-céntrica del `BeLayeredModel` (#2387). Puro `useMemo`:
 *  sin fetch, sin `useEffect`, sin side effects.
 *
 *  ```
 *  MountState ─┐
 *  builds ─────┼→ useBeLayeredModel ──→ useBeCommitMatrix ──→ BeCommitMatrix
 *  deploys ────┘  (join por SHA)         (agrupa, dedupea,     (sólo renderiza)
 *  appliedGit ─┘                          resuelve el ladder)
 *  ``` */
export function useBeCommitMatrix(layered: BeLayeredModel): BeCommitMatrix {
  return useMemo(() => buildBeCommitMatrix(layered), [layered]);
}

export function buildBeCommitMatrix(layered: BeLayeredModel): BeCommitMatrix {
  const allBuilds = [
    ...layered.registry.map((r) => r.build),
    ...layered.registryOrphans.map((r) => r.build),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at));

  const buildsByShaKey = indexBuildsByCommit(allBuilds);
  const deploysByVersion = indexDeploysByVersion(layered.prod.history);
  const currentVersion = layered.prod.currentVersion;
  const appliedKey = shaKey(layered.appliedSha);

  /** SHAs ya renderizados. El dedupe es **una sola vez** (decisión del user):
   *  gana el primer grupo en orden canonical → lease → resto, así una feature
   *  branch muestra sólo sus commits nuevos (coincide con su `↑ahead`).
   *
   *  ⚠ Invariante: el status de la fila (`isRunningInSbx`, `isCurrent`) se
   *  resuelve por SHA/version contra los registros de build/deploy — nunca
   *  por pertenencia al grupo ganador. Si no, un commit que corre en sbx pero
   *  perdió el dedupe quedaría sin indicador. */
  const seenShaKeys = new Set<string>();
  /** Claves de build ya consumidas por alguna fila de commit — lo que quede
   *  afuera arma el tail group de imágenes. */
  const usedBuildIds = new Set<number>();

  const groups: MatrixGroup[] = [];
  let commitRowCount = 0;

  for (const wt of layered.worktrees) {
    // La derivación corre sobre el log **completo** del worktree, antes del
    // dedupe: la topología necesita todos los commits para caminar la cadena
    // de primeros padres. Si se corriera después, un commit del tronco que
    // perdió el dedupe rompería la cadena y el resto quedaría mal atribuido.
    const branchOriginBySha = deriveCommitBranchOrigin(wt.commits);
    const rows: MatrixRow[] = [];
    for (const commit of wt.commits) {
      const key = shaKey(commit.sha);
      if (key) {
        if (seenShaKeys.has(key)) continue;
        seenShaKeys.add(key);
      }
      const builds = key ? buildsByShaKey.get(key) ?? [] : [];
      for (const b of builds) usedBuildIds.add(b.id);
      rows.push({
        key: commit.short || commit.sha.slice(0, 7),
        commit,
        sha: commit.sha,
        isMerge: commit.parents.length >= 2,
        branchOrigin: branchOriginBySha.get(commit.sha) ?? null,
        sbx: buildSbxCell(builds, key != null && key === appliedKey),
        prod: buildProdCell(builds, deploysByVersion, currentVersion),
      });
    }
    commitRowCount += rows.length;
    groups.push({
      kind: "worktree",
      label: wt.label,
      branch: wt.branch,
      isCanonical: wt.isCanonical,
      isApplied: wt.isApplied,
      lease:
        layered.lease.held && layered.lease.heldLabel === wt.label
          ? layered.lease
          : null,
      ahead: wt.ahead,
      behind: wt.behind,
      headSha: wt.git?.head_sha ?? null,
      headShort:
        wt.git?.head_short ??
        (wt.git?.head_sha ? wt.git.head_sha.slice(0, 7) : null),
      dirty: wt.git?.dirty ?? false,
      isLoadingCommits: wt.commitsSource == null,
      rows,
      blocks: buildMatrixRowBlocks(rows),
    });
  }

  // ── Tail 1 — imágenes cuyo commit no quedó visible en ningún grupo ──
  const orphanBuilds = allBuilds.filter((b) => !usedBuildIds.has(b.id));
  const orphanImageRows = buildOrphanImageRows(
    orphanBuilds,
    deploysByVersion,
    currentVersion,
    appliedKey,
  );
  if (orphanImageRows.length > 0) {
    groups.push(tailGroup("orphan-images", ORPHAN_IMAGES_LABEL, orphanImageRows));
  }

  // ── Tail 2 — deploys cuya version no matchea ninguna imagen conocida ──
  const knownVersions = new Set(
    allBuilds
      .map((b) => b.result?.version)
      .filter((v): v is string => !!v),
  );
  const orphanDeployRows: MatrixRow[] = [];
  const seenOrphanVersions = new Set<string>();
  for (const deploy of layered.prod.history) {
    if (knownVersions.has(deploy.version)) continue;
    if (seenOrphanVersions.has(deploy.version)) continue;
    seenOrphanVersions.add(deploy.version);
    const deploys = deploysByVersion.get(deploy.version) ?? [deploy];
    orphanDeployRows.push({
      key: `v${deploy.version}`,
      commit: null,
      sha: null,
      isMerge: false,
      branchOrigin: null,
      sbx: buildSbxCell([], false),
      prod: {
        deploys,
        isCurrent: deploy.version === currentVersion,
        lastAt: deploys[0]?.created_at ?? null,
        // Sin imagen conocida no ofrecemos re-deploy: el tag puede no existir
        // más en el registry y el POST fallaría del lado del mount-server.
        action: "none",
      },
    });
  }
  if (orphanDeployRows.length > 0) {
    groups.push(
      tailGroup("orphan-deploys", ORPHAN_DEPLOYS_LABEL, orphanDeployRows),
    );
  }

  return {
    // Los grupos de worktree se conservan aunque queden sin filas: el header
    // del grupo ES información (rama, lease, ahead/behind, dirty) y esconderlo
    // haría desaparecer un worktree existente cuyo log no cargó o quedó
    // enteramente absorbido por el dedupe.
    groups,
    commitRowCount,
    orphanImageCount: orphanImageRows.length,
    orphanDeployCount: orphanDeployRows.length,
  };
}

/** Reparte las filas de una rama en **un** tramo de tronco + **un** bloque por
 *  rama de origen, en ese orden: primero todo el tronco, después las ramas una
 *  debajo de la otra.
 *
 *  **Por qué no se intercalan** (pedido del user): en el orden del log, los
 *  commits de una rama salen justo después del merge que la trajo, así que los
 *  bloques caían en el medio del tronco. Con 5 ramas —el caso real de
 *  `gotita`— la línea principal del worktree quedaba picada en 6 tramos y no
 *  se entendía a qué rama pertenecía cada commit suelto. Separados, el worktree
 *  se lee en dos actos: "esto es lo que está en la rama" y después "esto es lo
 *  que entró por merges".
 *
 *  El tronco conserva el orden cronológico del log. Las ramas se listan por
 *  **primera aparición**, así que la que trajo el merge más reciente queda
 *  arriba: el mismo criterio de recencia que el resto del panel.
 *
 *  Cada rama es un bloque solo, aunque el log la emita en tramos separados: una
 *  rama mergeada N veces se dibujaba en N bloques sueltos (4 para
 *  `feat/reportes-whatsapp-boxit` en `boxit_v2`), que es justo lo que el
 *  agrupamiento viene a evitar. Agrupa por **nombre**, no por posición.
 *
 *  Exportada para tests: es la única regla de esta capa que no se ve en el
 *  output final sin renderizar. */
export function buildMatrixRowBlocks(rows: MatrixRow[]): MatrixRowBlock[] {
  const trunkRows: MatrixRow[] = [];
  const branchBlocks = new Map<string, Extract<MatrixRowBlock, { kind: "branch" }>>();
  const orderedBranches: Extract<MatrixRowBlock, { kind: "branch" }>[] = [];

  for (const row of rows) {
    if (row.branchOrigin == null) {
      trunkRows.push(row);
      continue;
    }
    const existing = branchBlocks.get(row.branchOrigin);
    if (existing) {
      existing.rows.push(row);
      continue;
    }
    const block: Extract<MatrixRowBlock, { kind: "branch" }> = {
      kind: "branch",
      branch: row.branchOrigin,
      rows: [row],
    };
    branchBlocks.set(row.branchOrigin, block);
    orderedBranches.push(block);
  }

  const blocks: MatrixRowBlock[] = [];
  if (trunkRows.length > 0) blocks.push({ kind: "trunk", rows: trunkRows });
  blocks.push(...orderedBranches);
  return blocks;
}

// --- Helpers privados ---

/** Índice `shaKey(commit) → builds` (más reciente primero).
 *
 *  El SHA source de un build se busca en tres lugares, en orden:
 *   1. `result.built_from_sha` — label OCI del FR #2165 (hoy siempre null).
 *   2. `result.sha` — short SHA (7) del commit source.
 *   3. `git_ref` cuando **tiene forma de SHA** — cubre el build `pending`
 *      recién disparado desde el 🔨 de una fila, que todavía no tiene
 *      `result`. Sin esto el cronómetro aparecería en el tail group en vez
 *      de en la fila del commit que el user acaba de buildear. */
function indexBuildsByCommit(
  builds: BuildRequest[],
): Map<string, BuildRequest[]> {
  const map = new Map<string, BuildRequest[]>();
  for (const b of builds) {
    const key = buildCommitKey(b);
    if (!key) continue;
    const arr = map.get(key);
    if (arr) arr.push(b);
    else map.set(key, [b]);
  }
  return map;
}

function buildCommitKey(build: BuildRequest): string | null {
  return (
    shaKey(build.result?.built_from_sha) ??
    shaKey(build.result?.sha) ??
    (looksLikeSha(build.git_ref) ? shaKey(build.git_ref) : null)
  );
}

function indexDeploysByVersion(
  history: BeDeployRequest[],
): Map<string, BeDeployRequest[]> {
  const map = new Map<string, BeDeployRequest[]>();
  const sorted = [...history].sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  );
  for (const d of sorted) {
    const arr = map.get(d.version);
    if (arr) arr.push(d);
    else map.set(d.version, [d]);
  }
  return map;
}

function buildSbxCell(
  builds: BuildRequest[],
  isRunningInSbx: boolean,
): MatrixSbxCell {
  const latest = builds[0] ?? null;
  return {
    builds,
    latest,
    state: sbxStateOf(latest),
    version:
      builds.find((b) => b.result?.version)?.result?.version ?? null,
    isRunningInSbx,
  };
}

function sbxStateOf(latest: BuildRequest | null): SbxCellState {
  if (!latest) return "none";
  switch (latest.status) {
    case "pending":
      return "pending";
    case "running":
      return "running";
    case "success":
      return "built";
    case "partial_failure":
      // Quedó imagen usable ⇒ deployable; sin version, es un fallo a efectos
      // de la matriz. El chip de la celda sigue mostrando "parcial".
      return latest.result?.version ? "built" : "failed";
    default:
      return "failed";
  }
}

/** Ladder de la columna Producción para una fila con `builds`. */
function buildProdCell(
  builds: BuildRequest[],
  deploysByVersion: Map<string, BeDeployRequest[]>,
  currentVersion: string | null,
): MatrixProdCell {
  const versions = builds
    .map((b) => b.result?.version)
    .filter((v): v is string => !!v);
  const deploys = versions.flatMap((v) => deploysByVersion.get(v) ?? []);
  deploys.sort((a, b) => b.created_at.localeCompare(a.created_at));
  const isCurrent =
    currentVersion != null && versions.includes(currentVersion);

  let action: ProdCellAction = "none";
  if (versions.length > 0 && !isCurrent) {
    action = deploys.some((d) => d.status === "success") ? "revert" : "deploy";
  }

  return {
    deploys,
    isCurrent,
    lastAt: deploys[0]?.created_at ?? null,
    action,
  };
}

function buildOrphanImageRows(
  orphanBuilds: BuildRequest[],
  deploysByVersion: Map<string, BeDeployRequest[]>,
  currentVersion: string | null,
  appliedKey: string | null,
): MatrixRow[] {
  // Agrupamos por commit source cuando se puede: varios builds del mismo
  // commit son UNA fila, igual que en los grupos de worktree. Los builds sin
  // SHA resoluble (ej. `git_ref="latest"` que nunca llegó a `result`) van
  // uno por fila — no hay con qué unirlos.
  const byKey = new Map<string, BuildRequest[]>();
  const keyless: BuildRequest[] = [];
  for (const b of orphanBuilds) {
    const key = buildCommitKey(b);
    if (!key) {
      keyless.push(b);
      continue;
    }
    const arr = byKey.get(key);
    if (arr) arr.push(b);
    else byKey.set(key, [b]);
  }

  const rows: MatrixRow[] = [];
  for (const [key, builds] of byKey) {
    const sha =
      builds[0].result?.built_from_sha ??
      builds[0].result?.sha ??
      builds[0].git_ref;
    rows.push({
      key,
      commit: null,
      sha,
      isMerge: false,
      branchOrigin: null,
      sbx: buildSbxCell(builds, key === appliedKey),
      prod: buildProdCell(builds, deploysByVersion, currentVersion),
    });
  }
  for (const b of keyless) {
    rows.push({
      key: `b${b.id}`,
      commit: null,
      sha: null,
      isMerge: false,
      branchOrigin: null,
      sbx: buildSbxCell([b], false),
      prod: buildProdCell([b], deploysByVersion, currentVersion),
    });
  }
  rows.sort((a, b) => {
    const aAt = a.sbx.latest?.created_at ?? "";
    const bAt = b.sbx.latest?.created_at ?? "";
    return bAt.localeCompare(aAt);
  });
  return rows;
}

function tailGroup(
  kind: "orphan-images" | "orphan-deploys",
  label: string,
  rows: MatrixRow[],
): MatrixGroup {
  return {
    kind,
    label,
    branch: null,
    isCanonical: false,
    isApplied: false,
    lease: null,
    ahead: null,
    behind: null,
    headSha: null,
    headShort: null,
    dirty: false,
    isLoadingCommits: false,
    rows,
    // Los tail rows no tienen `branchOrigin` (no salen de ningún log), así
    // que siempre son un único tramo de tronco.
    blocks: buildMatrixRowBlocks(rows),
  };
}
