import { useMemo } from "react";
import {
  CANONICAL_WORKTREE_LABEL,
  normalizeMountWorktrees,
  type BeDeployRequest,
  type BuildRequest,
  type MountState,
  type MountWorktreeItem,
} from "../../../../../api/types";
import {
  CANONICAL_REFS,
  type BeBranchModel,
  type BeBranchModelInput,
  type BranchCard,
  type BranchCardSbx,
  type CanonicalCard,
} from "../../../types/beBranchModel";

/** Últimos N días de builds considerados "activos" para el catálogo de
 *  ramas. Un build viejo cuya rama no tenga otras señales (worktree o
 *  deploy prod) cae a `orphanBuilds` — evita que ramas muertas ensucien
 *  la vista. */
const ACTIVE_BUILD_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

/** Modelo rama-céntrico del panel BE-2. Fusiona `MountState` (Sbx) +
 *  `BuildRequest[]` (registry) + `BeDeploysListItem` (Prod) en:
 *  - `canonical`: la card destacada del tope.
 *  - `branches`: N cards de rama unificando los 3 mundos.
 *  - `orphanBuilds`: builds cuya `git_ref` no matchea ninguna rama activa
 *    (van en la registry section con toggle opt-in).
 *
 *  Reglas de dedup por nombre de rama:
 *  - Alias `git_ref === "latest"` → apunta al canónico (main/master).
 *  - Un worktree y un build con la misma `git_ref` se fusionan en una
 *    sola card.
 *  - Rama activa = tiene al menos 1 de: worktree, build success en
 *    `ACTIVE_BUILD_WINDOW_MS`, o es la rama del último deploy success. */
export function useBeBranchModel(input: BeBranchModelInput): BeBranchModel {
  return useMemo(() => buildBeBranchModel(input), [
    input.mount,
    input.builds,
    input.deploys,
    input.appliedGit,
    input.canonicalHeadSha,
  ]);
}

export function buildBeBranchModel(input: BeBranchModelInput): BeBranchModel {
  const { mount, builds, deploys } = input;
  const appliedGit = input.appliedGit ?? null;
  const canonicalHeadShaBulk = input.canonicalHeadSha ?? null;

  const worktrees = normalizeMountWorktrees(mount);
  const canonicalWt =
    worktrees.find(
      (wt) =>
        wt.label === CANONICAL_WORKTREE_LABEL || wt.kind === "canonical",
    ) ?? null;

  const appliedLabel = mount?.applied_label ?? null;
  const canonicalApplied = appliedLabel === CANONICAL_WORKTREE_LABEL;
  // Cuando canonical está aplicado, el `applied_git` del bulk ES el git de
  // canonical — es el fallback cuando el detalle `/mount` no trae el worktree
  // canonical con git (que es lo normal: `worktrees` vacío).
  const canonicalBulkGit = canonicalApplied ? appliedGit : null;

  const canonicalRef =
    canonicalWt?.git?.ref ??
    canonicalWt?.branch ??
    canonicalBulkGit?.ref ??
    null;

  const canonical: CanonicalCard = {
    ref: canonicalRef,
    sha:
      canonicalWt?.git?.head_sha ??
      canonicalBulkGit?.head_sha ??
      canonicalHeadShaBulk,
    shortSha:
      canonicalWt?.git?.head_short ??
      canonicalBulkGit?.head_short ??
      (canonicalHeadShaBulk ? canonicalHeadShaBulk.slice(0, 7) : null),
    subject:
      canonicalWt?.git?.head_subject ?? canonicalBulkGit?.head_subject ?? null,
    authorName:
      canonicalWt?.git?.head_author ?? canonicalBulkGit?.head_author ?? null,
    committedAt:
      canonicalWt?.git?.head_at ?? canonicalBulkGit?.head_at ?? null,
    isAppliedNow: canonicalApplied,
    overriddenByLabel: !canonicalApplied ? appliedLabel : null,
  };

  // Version → build cross-lookup para localizar el commit del último
  // deploy prod success y decidir qué rama "corre en Prod".
  const buildByVersion = new Map<string, BuildRequest>();
  for (const b of builds) {
    const v = b.result?.version;
    if (v && !buildByVersion.has(v)) buildByVersion.set(v, b);
  }

  const successfulDeploys = (deploys?.history ?? []).filter(
    (d) => d.status === "success",
  );
  const currentDeploy: BeDeployRequest | null = successfulDeploys[0] ?? null;
  const currentBuild = currentDeploy
    ? (buildByVersion.get(currentDeploy.version) ?? null)
    : null;
  const currentDeployRef = currentBuild?.git_ref
    ? resolveRefAlias(currentBuild.git_ref, canonicalRef)
    : null;

  // Union de ramas por señales:
  //   1. Worktree en el mount (non-canonical).
  //   2. git_ref del último deploy success en prod.
  //   3. git_ref de builds recientes (dentro de ACTIVE_BUILD_WINDOW_MS).
  //   4. Canonical siempre presente como card, pero también como rama
  //      cuando tiene builds/deploys — la card branch respectiva
  //      absorbe la actividad.
  const activeCutoff = Date.now() - ACTIVE_BUILD_WINDOW_MS;

  const worktreeByRef = new Map<string, MountWorktreeItem>();
  for (const wt of worktrees) {
    if (wt.label === CANONICAL_WORKTREE_LABEL || wt.kind === "canonical") {
      continue;
    }
    const ref = wt.git?.ref ?? wt.branch ?? wt.label;
    if (ref) worktreeByRef.set(ref, wt);
  }

  const buildsByRef = new Map<string, BuildRequest[]>();
  for (const b of builds) {
    const resolved = resolveRefAlias(b.git_ref, canonicalRef) ?? b.git_ref;
    if (!resolved) continue;
    const arr = buildsByRef.get(resolved) ?? [];
    arr.push(b);
    buildsByRef.set(resolved, arr);
  }

  // Set de refs activas: canonical + worktrees + prod current + builds recientes
  const activeRefs = new Set<string>();
  if (canonicalRef) activeRefs.add(canonicalRef);
  for (const ref of worktreeByRef.keys()) activeRefs.add(ref);
  if (currentDeployRef) activeRefs.add(currentDeployRef);
  for (const [ref, bs] of buildsByRef) {
    if (bs.some((b) => new Date(b.created_at).getTime() >= activeCutoff)) {
      activeRefs.add(ref);
    }
  }

  const branches: BranchCard[] = [];
  for (const ref of activeRefs) {
    const isCanonical = ref === canonicalRef || CANONICAL_REFS.includes(ref);
    const wt = worktreeByRef.get(ref) ?? null;
    const bsForRef = [...(buildsByRef.get(ref) ?? [])].sort((a, b) =>
      b.created_at.localeCompare(a.created_at),
    );
    const lastSuccess =
      bsForRef.find((b) => b.status === "success" && b.result) ?? null;

    const sbx = buildSbxSide(ref, canonicalWt, wt, mount);
    const isRunningInProd = currentDeployRef === ref && !!currentDeploy;

    branches.push({
      name: ref,
      isCanonical,
      sbx,
      registry: {
        lastSuccessBuild: lastSuccess,
        totalBuilds: bsForRef.length,
      },
      prod: {
        currentDeploy: isRunningInProd ? currentDeploy : null,
        version:
          isRunningInProd && currentDeploy ? currentDeploy.version : null,
        sha:
          isRunningInProd && currentBuild?.result
            ? currentBuild.result.sha
            : null,
      },
      isRunningInProd,
    });
  }

  branches.sort((a, b) => {
    // canonical primero, luego la que corre en prod, luego por actividad.
    if (a.isCanonical && !b.isCanonical) return -1;
    if (!a.isCanonical && b.isCanonical) return 1;
    if (a.isRunningInProd && !b.isRunningInProd) return -1;
    if (!a.isRunningInProd && b.isRunningInProd) return 1;
    // fallback: activity via last build
    const aAt = a.registry.lastSuccessBuild?.created_at ?? "";
    const bAt = b.registry.lastSuccessBuild?.created_at ?? "";
    return bAt.localeCompare(aAt);
  });

  const orphanBuilds: BuildRequest[] = [];
  for (const b of builds) {
    const resolved = resolveRefAlias(b.git_ref, canonicalRef) ?? b.git_ref;
    if (!resolved || !activeRefs.has(resolved)) {
      orphanBuilds.push(b);
    }
  }
  orphanBuilds.sort((a, b) => b.created_at.localeCompare(a.created_at));

  return { canonical, branches, orphanBuilds };
}

/** Traduce el alias `"latest"` (usado por `POST /build` sin `git_ref`
 *  explícito) al ref del canónico. Preserva el resto de refs sin cambios. */
function resolveRefAlias(
  ref: string | null | undefined,
  canonicalRef: string | null,
): string | null {
  if (!ref) return null;
  if (ref === "latest" && canonicalRef) return canonicalRef;
  return ref;
}

function buildSbxSide(
  ref: string,
  canonicalWt: MountWorktreeItem | null,
  worktree: MountWorktreeItem | null,
  mount: MountState | null,
): BranchCardSbx {
  const appliedLabel = mount?.applied_label ?? null;
  const lease = mount?.lease ?? null;

  if (worktree) {
    const isApplied = worktree.label === appliedLabel;
    return {
      kind: "worktree",
      worktreeLabel: worktree.label,
      isApplied,
      dirty: worktree.git?.dirty ?? false,
      headSha: worktree.git?.head_sha ?? null,
      headShortSha: worktree.git?.head_short ?? null,
      headSubject: worktree.git?.head_subject ?? null,
      leaseHolderDevId: isApplied ? (lease?.held_by_dev_id ?? null) : null,
      leaseKind: isApplied ? (lease?.held_by_kind ?? null) : null,
      leaseExpiresInSec: isApplied ? (lease?.expires_in_sec ?? null) : null,
    };
  }
  if (
    canonicalWt &&
    (ref === canonicalWt.git?.ref || ref === canonicalWt.branch)
  ) {
    const isApplied = appliedLabel === CANONICAL_WORKTREE_LABEL;
    return {
      kind: "canonical",
      worktreeLabel: canonicalWt.label,
      isApplied,
      dirty: canonicalWt.git?.dirty ?? false,
      headSha: canonicalWt.git?.head_sha ?? null,
      headShortSha: canonicalWt.git?.head_short ?? null,
      headSubject: canonicalWt.git?.head_subject ?? null,
      leaseHolderDevId: null,
      leaseKind: null,
      leaseExpiresInSec: null,
    };
  }
  return {
    kind: "none",
    worktreeLabel: null,
    isApplied: false,
    dirty: false,
    headSha: null,
    headShortSha: null,
    headSubject: null,
    leaseHolderDevId: null,
    leaseKind: null,
    leaseExpiresInSec: null,
  };
}
