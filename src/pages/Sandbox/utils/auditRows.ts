import {
  normalizeMountWorktrees,
  type FeatureJob, type MountBulkAppliedGit, type MountBulkRow,
  type MountState, type MountWorktreeGit, type MountWorktreeItem,
  type ServiceLite,
} from "../../../api/types";

/** Cross-linkado feature_job por sandbox: los campos del job que la tabla
 *  necesita (id, plan_id, status, branch, commit) sin arrastrar el objeto
 *  completo. */
export interface AuditRowFeatureJob {
  id: number;
  plan_id: number;
  status: string;
  branch: string | null;
  result_commit: string | null;
}

/** Row del dashboard de auditoría. Combina:
 *  - `bulk`: siempre presente. Datos magros del sandbox (lease + queue length).
 *  - `mount`: opcional, viene del fetch per-slug de `GET /mount`. Contiene los
 *    worktrees enriquecidos con `git` (ref/head/subject/autor/dirty).
 *  - `service`: catálogo (`slug` / `name` / `stack`).
 *  - `linkedFeatureJob`: opcional, feature_job activo apuntando al service. */
export interface AuditRow {
  service: ServiceLite;
  bulk: MountBulkRow;
  mount: MountState | null;
  linkedFeatureJob: AuditRowFeatureJob | null;
}

/** Devuelve el worktree "protagonista" del sandbox para pintar en la tabla.
 *  Prioridad: `applied_label` (el que está corriendo AHORA) → `canonical` →
 *  primer worktree del array. Retorna `null` si el mount no está disponible
 *  o no hay worktrees. */
export function pickHeadWorktree(
  mount: MountState | null,
): MountWorktreeItem | null {
  if (!mount) return null;
  const worktrees = normalizeMountWorktrees(mount);
  if (worktrees.length === 0) return null;
  const applied = mount.applied_label;
  if (applied) {
    const hit = worktrees.find((w) => w.label === applied);
    if (hit) return hit;
  }
  const canonical = worktrees.find((w) => w.label === "canonical");
  if (canonical) return canonical;
  return worktrees[0];
}

/** Bloque `git` del worktree protagonista (helper). `null` si el enrich del
 *  BE llegó vacío (host git no respondió).
 *
 *  Prefiere el `bulk.applied_git` cuando está (FR MCP #1892 con `?enrich=git`)
 *  y cae al `mount` si el bulk no lo trae. La shape del bulk carece de
 *  `head_author_email` — para consumidores que necesitan el email hay que
 *  seguir apoyándose en el `mount` single. */
export function pickHeadGit(
  mount: MountState | null,
  bulk?: MountBulkRow | null,
): MountWorktreeGit | MountBulkAppliedGit | null {
  if (bulk?.applied_git) return bulk.applied_git;
  const wt = pickHeadWorktree(mount);
  return wt?.git ?? null;
}

/** True cuando el worktree corriendo (applied) tiene un `head_sha` distinto
 *  al `canonical` — señal de que este sandbox está adelante/detrás de main.
 *  `null` si no se puede determinar (falta el enrich de git, o no hay
 *  canonical, o el applied ya ES canonical).
 *
 *  Prefiere `bulk.applied_git.head_sha` + `bulk.canonical_head_sha`
 *  (FR MCP #1892) — evita el fan-out per-slug del `mount` single. */
export function appliedDiffersFromCanonical(
  mount: MountState | null,
  bulk?: MountBulkRow | null,
): boolean | null {
  if (bulk?.applied_label != null) {
    if (bulk.applied_label === "canonical") return false;
    const a = bulk.applied_git?.head_sha ?? null;
    const c = bulk.canonical_head_sha ?? null;
    if (a != null && c != null) return a !== c;
    // Bulk sin enrich: cae al mount si está.
  }
  if (!mount) return null;
  const applied = mount.applied_label;
  if (!applied || applied === "canonical") return false;
  const worktrees = normalizeMountWorktrees(mount);
  const appliedWt = worktrees.find((w) => w.label === applied);
  const canonicalWt = worktrees.find((w) => w.label === "canonical");
  const a = appliedWt?.git?.head_sha ?? null;
  const c = canonicalWt?.git?.head_sha ?? null;
  if (a == null || c == null) return null;
  return a !== c;
}

/** Statuses del feature_job que indican "el bot está esperando a un humano"
 *  — merge/answer/decision/rescue. Cross-linkeable a Bugs/FRs Pipeline tab. */
const FEATURE_JOB_HUMAN_GATE_STATUSES = new Set([
  "awaiting_answers", "ready_review", "awaiting_merge", "need_human", "failed",
]);

/** True cuando el sandbox está tomado por el auto-fixer Y el pipeline linkeado
 *  está esperando una acción humana (contestar / aprobar / mergear /
 *  reintentar). Es el disparador del chip "Necesita atención".
 *
 *  Prefiere `bulk.held_by_kind` (FR MCP #1892 — always-on en el bulk) y
 *  cae al `mount.lease.held_by_kind` para backends viejos. */
export function needsHumanAttention(
  row: {
    mount: MountState | null;
    bulk: Pick<MountBulkRow, "held_by_dev_id" | "held_by_kind">;
    linkedFeatureJob: AuditRowFeatureJob | null;
  },
): boolean {
  const heldByKind = row.bulk.held_by_kind
    ?? row.mount?.lease?.held_by_kind
    ?? null;
  const isAutofix = heldByKind === "autofix";
  if (!isAutofix) return false;
  const job = row.linkedFeatureJob;
  if (!job) return false;
  return FEATURE_JOB_HUMAN_GATE_STATUSES.has(job.status);
}

/** Convierte un `FeatureJob` en el subset `AuditRowFeatureJob`. */
export function toAuditRowFeatureJob(job: FeatureJob): AuditRowFeatureJob {
  return {
    id: job.id,
    plan_id: job.plan_id,
    status: job.status,
    branch: job.branch ?? null,
    result_commit: job.result_commit ?? null,
  };
}

/** Ensambla las rows del dashboard. Se filtra a services legibles (ACL en el
 *  workspace) y con `bulk` disponible — el resto es data enriquecida
 *  opcional que se pinta cuando llega.
 *
 *  `mountBySlug` es opcional: post FR MCP #1892 el listado se hidrata
 *  desde `bulk` (con `?enrich=git`) y ya no hace fan-out per-slug del
 *  single `GET /mount`. Sólo el drawer del sandbox seleccionado dispara
 *  el single on-demand — ahí no pasa por este builder. */
export function buildAuditRows(
  services: readonly ServiceLite[],
  bulkBySlug: Map<string, MountBulkRow>,
  mountBySlug: ReadonlyMap<string, MountState> | null,
  linkedFeatureJobBySlug: Map<string, AuditRowFeatureJob>,
  readableSlugs: ReadonlySet<string>,
): AuditRow[] {
  const rows: AuditRow[] = [];
  for (const s of services) {
    if (!readableSlugs.has(s.slug)) continue;
    const bulk = bulkBySlug.get(s.slug);
    if (!bulk) continue;
    rows.push({
      service: s,
      bulk,
      mount: mountBySlug?.get(s.slug) ?? null,
      linkedFeatureJob: linkedFeatureJobBySlug.get(s.slug) ?? null,
    });
  }
  return rows;
}
