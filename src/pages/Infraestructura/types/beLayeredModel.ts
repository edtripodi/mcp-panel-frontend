import type {
  BeDeployRequest,
  BuildRequest,
  MountBulkAppliedGit,
  MountCommitLinkedPlanRef,
  MountDiffResponse,
  MountWorktreeGit,
} from "../../../api/types";

/** Modelo de capas del panel BE unificado (#2359). Reemplaza el modelo
 *  rama-céntrico (`beBranchModel.ts`, #2180 Fase 3) — coexiste hasta la
 *  Fase 4 donde se retira el legacy.
 *
 *  4 capas verticales, de más profundo a más superficial:
 *    0 — Worktrees locales + commits (ground truth git).
 *    1 — Lease (apunta a un worktree).
 *    2 — Registry (imagen construida, `built_from_sha` → worktree).
 *    3 — Deploy Prod (imagen corriendo). */

/** Ítem de commit ready-to-render. Es el subset de `MountCommit` que el
 *  panel muestra inline en `WorktreeCommitRow` — sin author_email ni
 *  parents (ambos se buscan on-demand en el detalle expandido). */
export interface WorktreeCommitPreview {
  sha: string;
  short: string;
  subject: string;
  authorName: string;
  /** ISO-8601 UTC del author date. */
  at: string;
  /** Chip clickeable con el Plan/FR/Bug/Directive que originó este commit
   *  (FR #2163). Null → sin `PlanChip`, commit "push manual". */
  linkedPlanRef: MountCommitLinkedPlanRef | null;
  /** SHAs de los padres (1 en fast-forward, 2+ en merges). Es el único insumo
   *  con el que se puede derivar de qué rama vino cada commit — el BE no manda
   *  esa atribución. Ver `utils/commitBranchOrigin.ts`. Vacío en los commits
   *  sintetizados desde el `git` del worktree (que no tiene `parents`). */
  parents: string[];
  /** `true` si el SHA está en el remoto (`origin`), `false` si sólo existe en
   *  el checkout local, `null` si el backend no reportó el flag (compat
   *  pre-v2, o commits sintetizados desde `wt.git.head_*` que no lo traen).
   *  El gate del build sólo bloquea con `false` **explícito** — `null`
   *  degrada al 400 del BE. */
  inRemote: boolean | null;
}

/** Una entrada de la Capa 0. Fusiona:
 *  - `MountWorktreeItem` del `MountState`.
 *  - Enriquecimiento `WorktreeGitStatusResponse` (`ahead/behind` + `log`).
 *  - Fallback `MountRecentCommitsResponse` cuando el status no responde.
 *  - Builds cuya `git_ref` matchea el branch del worktree.
 *  - Diff on-demand vs canonical (Fase 3). */
export interface WorktreeLayerItem {
  /** Label del worktree en el mount (`canonical`, `<uuid>`, etc.). */
  label: string;
  /** Discriminador. `canonical` es la rama base; el resto son leases. */
  kind: "canonical" | "lease" | string;
  branch: string | null;
  /** Bloque git del `MountWorktreeItem`. Puede ser null si el host git no
   *  respondió al momento del bulk. */
  git: MountWorktreeGit | null;
  /** Divergencia contra el upstream configurado (no contra canonical). */
  ahead: number | null;
  behind: number | null;
  /** Top-N commits ready-to-render. Vacío mientras no llegue la query. */
  commits: WorktreeCommitPreview[];
  /** De dónde vino la lista de commits — para telemetry/debug: `worktree_git`
   *  del endpoint enriquecido, `recent_commits` como fallback, o `null` si
   *  ninguna respondió todavía. */
  commitsSource: "worktree_git" | "recent_commits" | null;
  /** True si este worktree es el `applied_label` del mount. */
  isApplied: boolean;
  /** True si `label === CANONICAL_WORKTREE_LABEL` o `kind === "canonical"`. */
  isCanonical: boolean;
  /** Diff vs canonical, lazy (Fase 3). Null hasta que el user pida el diff. */
  diffVsCanonical: MountDiffResponse | null;
  /** Builds cuya `git_ref` resuelto matchea el branch de este worktree. */
  builds: BuildRequest[];
}

/** Estado de la Capa 1 — proyección `MountLease` con lookup del worktree
 *  apuntado ya resuelto (para dibujar la flecha SVG). */
export interface LeaseLayerState {
  held: boolean;
  heldByKind: "free" | "dev" | "autofix" | string;
  heldByDevId: number | null;
  heldByMe: boolean;
  /** Label del worktree apuntado por el lease. Null cuando `held=false`. */
  heldLabel: string | null;
  expiresInSec: number | null;
  expired: boolean;
  /** Referencia resuelta al item de Capa 0. Null cuando `held=false` o
   *  el label no matchea (edge case). */
  pointsTo: WorktreeLayerItem | null;
}

/** Una entrada de la Capa 2 — un `BuildRequest` con la trazabilidad al
 *  worktree de origen (`built_from_sha`, FR #2165 mergeado BE 0ede9af) y
 *  los flags `runningIn*` para el pintado del badge de estado. */
export interface RegistryLayerItem {
  build: BuildRequest;
  /** SHA del commit desde el que se buildeó la imagen (label OCI
   *  `built_from_sha`, FR #2165). Null en builds viejos anteriores al
   *  deploy del FR (compat retroactiva). */
  builtFromSha: string | null;
  /** Ref (branch/tag) desde la que se buildeó. Info-only. */
  builtFromRef: string | null;
  /** Label del worktree cuyo `git.head_sha === builtFromSha`. Null → orphan. */
  originWorktreeLabel: string | null;
  /** True cuando `build.result.sha` matchea el `applied_git.head_sha` — la
   *  imagen fue armada desde el commit que hoy corre el sandbox. */
  isRunningInSbx: boolean;
  /** True cuando `build.result.version === prod.currentVersion`. */
  isRunningInProd: boolean;
  /** True cuando no hay worktree activo que matchee el `builtFromSha`. Se
   *  filtra por default; hay un toggle "Incluir huérfanas" en el registry. */
  isOrphan: boolean;
}

/** Estado de la Capa 3 — proyección de `BeDeploysListItem` para el service
 *  con el lookup `runningImage → RegistryLayerItem` ya resuelto. */
export interface ProdLayerState {
  /** Último deploy `success`. Null si nunca se deployó. */
  currentDeploy: BeDeployRequest | null;
  currentVersion: string | null;
  /** Deploy en curso (`status ∈ {requested, running}`). Null cuando no hay. */
  activeInFlight: BeDeployRequest | null;
  history: BeDeployRequest[];
  /** Item del registry cuyo `build.result.version === currentVersion`. */
  runningImage: RegistryLayerItem | null;
  /** Ref (branch/tag) del commit corriendo — sacada del worktree origin
   *  cuando el join resolvió. Null cuando `runningImage` es null o el wt
   *  origin ya no existe. */
  runningRef: string | null;
  /** Commit detail (subject/autor/at) del `build.result.sha` corriendo.
   *  Join: primero busca en `wt.commits` (log del wt origin) — si el commit
   *  cayó fuera del rango top-N, degrada a `wt.git.head_*` cuando el HEAD
   *  del wt COINCIDE con el SHA. Sino null (sólo SHA visible en el banner). */
  runningCommit: WorktreeCommitPreview | null;
}

/** Modelo agregado del panel BE unificado (#2359). Input de `useBeLayeredModel`. */
export interface BeLayeredModel {
  /** Capa 0. Sort: canonical primero, luego lease-holder, luego por
   *  `git.head_at` desc (más reciente arriba). */
  worktrees: WorktreeLayerItem[];
  /** Capa 1. */
  lease: LeaseLayerState;
  /** Capa 2 — builds visibles (no huérfanos por default). El consumer
   *  suma `registryOrphans` al toggle "Incluir huérfanas". */
  registry: RegistryLayerItem[];
  /** Builds cuyo `builtFromSha` no matchea ningún worktree activo. Separados
   *  del `registry` para el toggle "Incluir huérfanas" del panel. */
  registryOrphans: RegistryLayerItem[];
  /** Count de `registryOrphans` — atajo para el header sin recorrer el array. */
  registryOrphanCount: number;
  /** Capa 3. */
  prod: ProdLayerState;
  /** Ref (branch) del canónico resuelto. */
  canonicalRef: string | null;
  /** SHA del HEAD del canonical resuelto. */
  canonicalSha: string | null;
  /** `mount.applied_label` — qué worktree corre hoy en el sandbox. */
  appliedLabel: string | null;
  /** SHA del HEAD del worktree aplicado, con el fallback al `applied_git`
   *  del bulk ya resuelto. Expuesto para que los consumers (ej.
   *  `useBeCommitMatrix`) no repitan la cadena de fallbacks. */
  appliedSha: string | null;
}

/** Refs canónicas conocidas — usadas para marcar `isCanonical` cuando el
 *  mount no tiene una entrada worktree canonical (edge case). Alineado con
 *  `CANONICAL_REFS` del `beBranchModel.ts`. */
export const CANONICAL_REFS: readonly string[] = ["main", "master"];
