import { useMemo } from "react";
import {
  CANONICAL_WORKTREE_LABEL,
  normalizeMountWorktrees,
  type BeDeployRequest,
  type BeDeploysListItem,
  type BuildRequest,
  type MountBulkAppliedGit,
  type MountCommit,
  type MountRecentCommitsResponse,
  type MountState,
  type WorktreeGitStatusResponse,
} from "../../../../../api/types";
import {
  CANONICAL_REFS,
  type BeLayeredModel,
  type LeaseLayerState,
  type ProdLayerState,
  type RegistryLayerItem,
  type WorktreeCommitPreview,
  type WorktreeLayerItem,
} from "../../../types/beLayeredModel";
import { shaKey, shaMatches } from "../../../../../lib/shaMatch";

/** Input del hook agregador. Todas las queries se disparan desde el panel
 *  padre (`BeUnifiedDetailPanel`) — el hook es puro `useMemo`. `Map` inputs
 *  para no forzar reruns cuando cambia el shape pero no el contenido. */
export interface BeLayeredModelInput {
  mount: MountState | null;
  builds: BuildRequest[];
  deploys: BeDeploysListItem | null;
  /** Git enriquecido del bulk (`applied_git`). Fallback para el canonical
   *  cuando `mount.worktrees` no trae el bloque canonical enriquecido. */
  appliedGit?: MountBulkAppliedGit | null;
  /** SHA del HEAD canonical del bulk. Fallback igual que `appliedGit`. */
  canonicalHeadSha?: string | null;
  /** Enriquecimiento `GET /worktrees/{label}/git` keyed por label. Vacío OK
   *  (degrada a `recentCommitsByLabel` o mount-only). */
  worktreeGitByLabel?: Map<string, WorktreeGitStatusResponse>;
  /** Fallback `GET /mount/recent_commits?worktree=` keyed por label. */
  recentCommitsByLabel?: Map<string, MountRecentCommitsResponse>;
}

const EMPTY_WT_GIT_MAP = new Map<string, WorktreeGitStatusResponse>();
const EMPTY_RECENT_MAP = new Map<string, MountRecentCommitsResponse>();

/** Modelo de capas del panel BE unificado (#2359). Fusiona `MountState` (Sbx)
 *  + `BuildRequest[]` (registry) + `BeDeploysListItem` (Prod) + enriquecimiento
 *  git en 4 capas verticales. Reglas de agregación:
 *   - Alias `git_ref === "latest"` → resuelve a canonical.
 *   - Sort worktrees: canonical → lease-holder → `git.head_at` desc.
 *   - Registry `originWorktreeLabel` = worktree cuyo `git.head_sha` matchea
 *     por **prefijo** el `builtFromSha` (o el `result.sha` corto de 7 chars
 *     como fallback) — ver `lib/shaMatch.ts`.
 *   - `runningImage` = registry item cuyo `build.result.version === currentVersion`. */
export function useBeLayeredModel(input: BeLayeredModelInput): BeLayeredModel {
  return useMemo(() => buildBeLayeredModel(input), [
    input.mount,
    input.builds,
    input.deploys,
    input.appliedGit,
    input.canonicalHeadSha,
    input.worktreeGitByLabel,
    input.recentCommitsByLabel,
  ]);
}

export function buildBeLayeredModel(
  input: BeLayeredModelInput,
): BeLayeredModel {
  const { mount, builds, deploys } = input;
  const appliedGit = input.appliedGit ?? null;
  const canonicalHeadShaBulk = input.canonicalHeadSha ?? null;
  const wtGitMap = input.worktreeGitByLabel ?? EMPTY_WT_GIT_MAP;
  const recentMap = input.recentCommitsByLabel ?? EMPTY_RECENT_MAP;

  const rawWorktrees = normalizeMountWorktrees(mount);
  const appliedLabel = mount?.applied_label ?? null;
  const lease = mount?.lease ?? null;

  // Detectar canonical: primero por label reservado, luego por kind, luego
  // por match del ref contra CANONICAL_REFS.
  const canonicalWt =
    rawWorktrees.find(
      (wt) => wt.label === CANONICAL_WORKTREE_LABEL || wt.kind === "canonical",
    ) ?? null;
  const canonicalApplied = appliedLabel === CANONICAL_WORKTREE_LABEL;
  const canonicalBulkGit = canonicalApplied ? appliedGit : null;

  const canonicalRef =
    canonicalWt?.git?.ref ??
    canonicalWt?.branch ??
    canonicalBulkGit?.ref ??
    null;

  const canonicalSha =
    canonicalWt?.git?.head_sha ??
    canonicalBulkGit?.head_sha ??
    canonicalHeadShaBulk;

  // Sintetizar item canonical si no vino en `mount.worktrees`. Motivo: el
  // detail `/mount` casi nunca trae la entry canonical (el enriquecimiento
  // git vive en el bulk `applied_git`). Antes exigíamos tener `canonicalSha`
  // o `canonicalRef` para sintetizar, pero eso dejaba la sección "Worktrees
  // locales" en 0 cuando el bulk todavía no cargó — el usuario veía "Sin
  // worktrees en el sandbox" aunque el sandbox está corriendo canonical.
  // Fix: sintetizamos también con sólo `applied_label === "canonical"` (o
  // ausencia de lease apuntando a otro label) — la card muestra el chip
  // "canonical" + placeholder de git y se enriquece cuando el bulk llega.
  // Guard `mount != null` para no sintetizar cuando el mount todavía no
  // cargó (evita mostrar una card canonical fantasma al primer render).
  const hasCanonicalInMount = canonicalWt != null;
  const impliesCanonical =
    mount != null &&
    (appliedLabel === CANONICAL_WORKTREE_LABEL ||
      (!lease?.held && rawWorktrees.length === 0));
  const shouldSynthesizeCanonical =
    !hasCanonicalInMount &&
    (canonicalSha != null || canonicalRef != null || impliesCanonical);

  const worktrees: WorktreeLayerItem[] = [];

  if (shouldSynthesizeCanonical) {
    worktrees.push(
      buildWorktreeLayerItem(
        {
          label: CANONICAL_WORKTREE_LABEL,
          branch: canonicalRef,
          kind: "canonical",
          git: canonicalBulkGit
            ? {
              ref: canonicalBulkGit.ref,
              head_sha: canonicalBulkGit.head_sha,
              head_short: canonicalBulkGit.head_short,
              head_subject: canonicalBulkGit.head_subject,
              head_author: canonicalBulkGit.head_author,
              head_author_email: canonicalBulkGit.head_author_email ?? null,
              head_at: canonicalBulkGit.head_at,
              dirty: canonicalBulkGit.dirty,
            }
            : null,
        },
        {
          appliedLabel,
          builds,
          canonicalRef,
          wtGitMap,
          recentMap,
        },
      ),
    );
  }

  for (const wt of rawWorktrees) {
    worktrees.push(
      buildWorktreeLayerItem(
        {
          label: wt.label,
          branch: wt.branch ?? null,
          kind: wt.kind ?? "lease",
          git: wt.git,
        },
        {
          appliedLabel,
          builds,
          canonicalRef,
          wtGitMap,
          recentMap,
        },
      ),
    );
  }

  // Sintetizar card para `applied_label` cuando el backend devuelve
  // `worktrees=[]` pero el mount tiene un applied no-canonical. Sin esto el
  // panel se queda sin card para el worktree que efectivamente corre en
  // Sandbox (ni chip "En Sandbox", ni target visible para el LeaseRibbon).
  // Ver HAR de gotita 2026-07-29: applied="feature-2358", worktrees=[]. El
  // git viene del bulk (`appliedGit`), commits se traen via wtGitMap.
  const appliedNeedsSynthesis =
    appliedLabel != null &&
    appliedLabel !== CANONICAL_WORKTREE_LABEL &&
    !worktrees.some((wt) => wt.label === appliedLabel);
  if (appliedNeedsSynthesis) {
    const bulkGit = appliedGit
      ? {
        ref: appliedGit.ref,
        head_sha: appliedGit.head_sha,
        head_short: appliedGit.head_short,
        head_subject: appliedGit.head_subject,
        head_author: appliedGit.head_author,
        head_author_email: appliedGit.head_author_email ?? null,
        head_at: appliedGit.head_at,
        dirty: appliedGit.dirty,
      }
      : null;
    worktrees.push(
      buildWorktreeLayerItem(
        {
          label: appliedLabel!,
          branch: bulkGit?.ref ?? null,
          kind: "lease",
          git: bulkGit,
        },
        {
          appliedLabel,
          builds,
          canonicalRef,
          wtGitMap,
          recentMap,
        },
      ),
    );
  }

  // Sintetizar card para el target del lease si el backend tampoco lo trae
  // en `worktrees[]` y no coincide con applied ni canonical (edge case:
  // lease sobre un wt que aún no se aplicó). Sin git en el bulk → placeholder.
  const leaseHeldLabel = lease?.held_label ?? null;
  const leaseNeedsSynthesis =
    leaseHeldLabel != null &&
    leaseHeldLabel !== CANONICAL_WORKTREE_LABEL &&
    !worktrees.some((wt) => wt.label === leaseHeldLabel);
  if (leaseNeedsSynthesis) {
    worktrees.push(
      buildWorktreeLayerItem(
        {
          label: leaseHeldLabel!,
          branch: null,
          kind: "lease",
          git: null,
        },
        {
          appliedLabel,
          builds,
          canonicalRef,
          wtGitMap,
          recentMap,
        },
      ),
    );
  }

  worktrees.sort((a, b) => {
    // Canonical primero.
    if (a.isCanonical && !b.isCanonical) return -1;
    if (!a.isCanonical && b.isCanonical) return 1;
    // Luego el que tiene el lease.
    const aHeld = lease?.held_label === a.label;
    const bHeld = lease?.held_label === b.label;
    if (aHeld && !bHeld) return -1;
    if (!aHeld && bHeld) return 1;
    // Fallback: head_at desc (más reciente arriba).
    const aAt = a.git?.head_at ?? "";
    const bAt = b.git?.head_at ?? "";
    return bAt.localeCompare(aAt);
  });

  const wtByLabel = new Map<string, WorktreeLayerItem>();
  // Indexado por PREFIJO de 7 chars, no por el SHA completo: el join contra
  // `build.result.sha` (short, 7) fallaba con `Map.get(sha40)`. Ver
  // `lib/shaMatch.ts`.
  const wtByHeadSha = new Map<string, WorktreeLayerItem>();
  for (const wt of worktrees) {
    wtByLabel.set(wt.label, wt);
    const key = shaKey(wt.git?.head_sha);
    if (key && !wtByHeadSha.has(key)) wtByHeadSha.set(key, wt);
  }

  // Capa 1 — lease.
  const leaseState: LeaseLayerState = lease
    ? {
      held: lease.held ?? false,
      heldByKind: lease.held_by_kind ?? "free",
      heldByDevId: lease.held_by_dev_id ?? null,
      heldByMe: lease.held_by_me ?? false,
      heldLabel: lease.held_label ?? null,
      expiresInSec: lease.expires_in_sec ?? null,
      expired: lease.expired ?? false,
      pointsTo: lease.held_label ? wtByLabel.get(lease.held_label) ?? null : null,
    }
    : {
      held: false,
      heldByKind: "free",
      heldByDevId: null,
      heldByMe: false,
      heldLabel: null,
      expiresInSec: null,
      expired: false,
      pointsTo: null,
    };

  // Capa 3 (parcial — necesitamos currentVersion antes de armar Capa 2).
  const successfulDeploys = (deploys?.history ?? []).filter(
    (d) => d.status === "success",
  );
  const currentDeploy: BeDeployRequest | null = successfulDeploys[0] ?? null;
  const activeInFlight: BeDeployRequest | null =
    (deploys?.history ?? []).find(
      (d) => d.status === "requested" || d.status === "running",
    ) ?? null;
  const currentVersion = currentDeploy?.version ?? null;

  // Applied SHA — necesario para `isRunningInSbx` de los registry items.
  const appliedWt = appliedLabel ? wtByLabel.get(appliedLabel) : null;
  const appliedSha =
    appliedWt?.git?.head_sha ?? appliedGit?.head_sha ?? null;

  // Capa 2 — registry.
  const registryAll: RegistryLayerItem[] = builds.map((build) => {
    const builtFromSha = build.result?.built_from_sha ?? null;
    const builtFromRef = build.result?.built_from_ref ?? null;
    // Fallback para builds sin `built_from_sha` (hoy: todos — el label OCI
    // del FR #2165 no llega en ningún build real): joinean por
    // `build.result.sha`, que es el SHA **corto** (7) del commit source.
    // Por eso el lookup va por `shaKey`, no por igualdad: comparar 7 chars
    // contra los 40 de `git.head_sha` nunca matcheaba (bug del join, mismo
    // linaje que #2241).
    const joinSha = builtFromSha ?? build.result?.sha ?? null;
    const joinKey = shaKey(joinSha);
    const originWt = joinKey ? wtByHeadSha.get(joinKey) ?? null : null;
    const isOrphan = originWt == null;

    const buildSha = build.result?.sha ?? null;
    const isRunningInSbx = shaMatches(buildSha, appliedSha);
    const isRunningInProd = !!(
      currentVersion && build.result?.version === currentVersion
    );

    return {
      build,
      builtFromSha,
      builtFromRef,
      originWorktreeLabel: originWt?.label ?? null,
      isRunningInSbx,
      isRunningInProd,
      isOrphan,
    };
  });

  // Wire de vuelta: cada worktree publica sus builds asociados.
  const buildsByLabel = new Map<string, BuildRequest[]>();
  for (const item of registryAll) {
    const label = item.originWorktreeLabel;
    if (!label) continue;
    const arr = buildsByLabel.get(label) ?? [];
    arr.push(item.build);
    buildsByLabel.set(label, arr);
  }
  // Fallback ref-based join: alias `latest` → canonical.
  for (const build of builds) {
    const resolved = resolveRefAlias(build.git_ref, canonicalRef);
    if (!resolved) continue;
    // buscar wt con branch === resolved
    const wt = worktrees.find((w) => w.branch === resolved);
    if (wt && !wt.builds.some((b) => b.id === build.id)) {
      wt.builds.push(build);
    }
  }
  // Publicar los builds join por SHA en los wt correspondientes.
  for (const wt of worktrees) {
    const extra = buildsByLabel.get(wt.label) ?? [];
    for (const b of extra) {
      if (!wt.builds.some((existing) => existing.id === b.id)) {
        wt.builds.push(b);
      }
    }
    wt.builds.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  const registry = registryAll.filter((r) => !r.isOrphan);
  const registryOrphans = registryAll.filter((r) => r.isOrphan);
  registry.sort((a, b) =>
    b.build.created_at.localeCompare(a.build.created_at),
  );
  registryOrphans.sort((a, b) =>
    b.build.created_at.localeCompare(a.build.created_at),
  );
  const registryOrphanCount = registryOrphans.length;

  // Capa 3 (completa) — runningImage lookup.
  const runningImage = currentVersion
    ? registryAll.find(
      (r) => r.build.result?.version === currentVersion,
    ) ?? null
    : null;

  // Join extra: sacar ref + commit detail del build corriendo. Fuente
  // primaria: `wt.commits` del origin (subject/autor ya listos). Fallback:
  // `wt.git.head_*` cuando el HEAD del wt aún coincide con el SHA corriendo.
  let runningRef: string | null = null;
  let runningCommit: WorktreeCommitPreview | null = null;
  if (runningImage) {
    const originLabel = runningImage.originWorktreeLabel;
    const originWt = originLabel ? wtByLabel.get(originLabel) ?? null : null;
    runningRef =
      originWt?.branch ??
      originWt?.git?.ref ??
      runningImage.builtFromRef ??
      runningImage.build.git_ref ??
      null;
    const runningSha = runningImage.build.result?.sha ?? null;
    if (runningSha && originWt) {
      const fromLog =
        originWt.commits.find((c) => shaMatches(c.sha, runningSha)) ?? null;
      if (fromLog) {
        runningCommit = fromLog;
      } else if (
        shaMatches(originWt.git?.head_sha, runningSha) &&
        originWt.git?.head_subject &&
        originWt.git.head_author &&
        originWt.git.head_at
      ) {
        runningCommit = {
          // `runningSha` es el short (7) del build; el HEAD del wt que acaba
          // de matchear tiene el SHA completo — preferimos ese.
          sha: originWt.git.head_sha ?? runningSha,
          short: originWt.git.head_short ?? runningSha.slice(0, 7),
          subject: originWt.git.head_subject,
          authorName: originWt.git.head_author,
          at: originWt.git.head_at,
          linkedPlanRef: null,
          // El bloque `git` del worktree no trae `parents` — sin ellos este
          // commit sintetizado no participa de la derivación de rama origen.
          parents: [],
          // Sintetizado desde `wt.git.head_*` (no viene el flag). `null`
          // degrada elegante: el UI no bloquea, el BE decide con 400 si aplica.
          inRemote: null,
        };
      }
    }
  }

  const prodState: ProdLayerState = {
    currentDeploy,
    currentVersion,
    activeInFlight,
    history: deploys?.history ?? [],
    runningImage,
    runningRef,
    runningCommit,
  };

  return {
    worktrees,
    lease: leaseState,
    registry,
    registryOrphans,
    registryOrphanCount,
    prod: prodState,
    canonicalRef,
    canonicalSha,
    appliedLabel,
    appliedSha,
  };
}

// --- Helpers privados ---

interface WorktreeBuildContext {
  appliedLabel: string | null;
  builds: BuildRequest[];
  canonicalRef: string | null;
  wtGitMap: Map<string, WorktreeGitStatusResponse>;
  recentMap: Map<string, MountRecentCommitsResponse>;
}

interface WorktreeSeed {
  label: string;
  branch: string | null;
  kind: string;
  git: import("../../../../../api/types").MountWorktreeGit | null;
}

function buildWorktreeLayerItem(
  seed: WorktreeSeed,
  ctx: WorktreeBuildContext,
): WorktreeLayerItem {
  const isCanonical =
    seed.label === CANONICAL_WORKTREE_LABEL ||
    seed.kind === "canonical" ||
    (seed.branch != null && CANONICAL_REFS.includes(seed.branch));
  const isApplied = ctx.appliedLabel === seed.label;

  const gitStatus = ctx.wtGitMap.get(seed.label) ?? null;
  const recent = ctx.recentMap.get(seed.label) ?? null;

  const commitsSource: WorktreeLayerItem["commitsSource"] = gitStatus
    ? "worktree_git"
    : recent
      ? "recent_commits"
      : null;
  const rawCommits: MountCommit[] =
    gitStatus?.log ?? recent?.commits ?? [];
  const commits: WorktreeCommitPreview[] = rawCommits.map((c) => ({
    sha: c.sha,
    short: c.short,
    subject: c.subject,
    authorName: c.author_name,
    at: c.at,
    linkedPlanRef: c.linked_plan_ref ?? null,
    parents: c.parents ?? [],
    inRemote: c.in_remote ?? null,
  }));

  return {
    label: seed.label,
    kind: seed.kind,
    branch: seed.branch ?? seed.git?.ref ?? null,
    git: seed.git,
    ahead: gitStatus?.ahead ?? null,
    behind: gitStatus?.behind ?? null,
    commits,
    commitsSource,
    isApplied,
    isCanonical,
    diffVsCanonical: null,
    builds: [],
  };
}

/** Alias `"latest"` → canonical (mismo que `beBranchModel`). Preserva el
 *  resto de refs sin cambios. */
export function resolveRefAlias(
  ref: string | null | undefined,
  canonicalRef: string | null,
): string | null {
  if (!ref) return null;
  if (ref === "latest" && canonicalRef) return canonicalRef;
  return ref;
}
