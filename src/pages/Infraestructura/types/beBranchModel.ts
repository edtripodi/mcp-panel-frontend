import type {
  BeDeployRequest,
  BeDeploysListItem,
  BuildRequest,
  MountBulkAppliedGit,
  MountState,
} from "../../../api/types";

/** Rama canónica del service. Siempre está — la card se muestra al tope
 *  del panel BE-2 aunque un worktree la pise. Cuando `isAppliedNow` es
 *  false, `overriddenByLabel` indica cuál. */
export interface CanonicalCard {
  ref: string | null;
  sha: string | null;
  shortSha: string | null;
  subject: string | null;
  authorName: string | null;
  /** ISO-8601 UTC del último commit. */
  committedAt: string | null;
  isAppliedNow: boolean;
  overriddenByLabel: string | null;
}

/** Sub-estado de una rama del lado Sandbox. `kind`:
 *  - "canonical": la rama coincide con el canónico (sin worktree propio).
 *  - "worktree": hay un `MountWorktreeItem` para esta rama.
 *  - "none": la rama no está montada en sandbox (existe solo en prod o
 *    en el registry). */
export interface BranchCardSbx {
  kind: "canonical" | "worktree" | "none";
  worktreeLabel: string | null;
  isApplied: boolean;
  dirty: boolean;
  headSha: string | null;
  headShortSha: string | null;
  headSubject: string | null;
  leaseHolderDevId: number | null;
  leaseKind: string | null;
  leaseExpiresInSec: number | null;
}

export interface BranchCardRegistry {
  lastSuccessBuild: BuildRequest | null;
  totalBuilds: number;
}

export interface BranchCardProd {
  currentDeploy: BeDeployRequest | null;
  version: string | null;
  sha: string | null;
}

/** Card de una rama fusionando Sbx + Registry + Prod. */
export interface BranchCard {
  name: string;
  isCanonical: boolean;
  sbx: BranchCardSbx;
  registry: BranchCardRegistry;
  prod: BranchCardProd;
  /** true si esta rama es la del último deploy success en prod. La card
   *  se renderiza con `border-success` + chip "corre en Prod". */
  isRunningInProd: boolean;
}

export interface BeBranchModel {
  canonical: CanonicalCard;
  branches: BranchCard[];
  /** Builds cuya `git_ref` no matchea ninguna rama en `branches[]`. Se
   *  listan en la `BeUnifiedRegistrySection` con toggle "Incluir huérfanas". */
  orphanBuilds: BuildRequest[];
}

/** Input del modelo. `deploys` es el ítem del service en `ListBeDeploysResponse`
 *  (o null si nunca se deployó); no viene el array completo — el llamador ya
 *  hizo el filter por `service_slug`. */
export interface BeBranchModelInput {
  mount: MountState | null;
  builds: BuildRequest[];
  deploys: BeDeploysListItem | null;
  /** Git del worktree aplicado, del bulk enriquecido (`?enrich=git`). Fallback
   *  para poblar la card canonical cuando el detalle `/mount` no trae worktrees
   *  con git (caso canonical, que es el 99%). */
  appliedGit?: MountBulkAppliedGit | null;
  /** SHA (completo) del HEAD de canonical, del bulk enriquecido. */
  canonicalHeadSha?: string | null;
}

/** Refs canónicas conocidas — usadas para marcar `isCanonical` cuando el
 *  mount no tiene una entrada worktree canonical (edge case). Coincide
 *  con la convención del ex-`ProdBeDetailPanel.groupBuildsByRef`. */
export const CANONICAL_REFS: readonly string[] = ["main", "master"];
