import {
  normalizeMountWorktrees,
  type FeatureJob, type MountBulkRow, type MountState,
  type MountWorktreeGit, type MountWorktreeItem, type ServiceLite,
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
 *  BE llegó vacío (host git no respondió). */
export function pickHeadGit(mount: MountState | null): MountWorktreeGit | null {
  const wt = pickHeadWorktree(mount);
  return wt?.git ?? null;
}

/** True cuando el worktree corriendo (applied) tiene un `head_sha` distinto
 *  al `canonical` — señal de que este sandbox está adelante/detrás de main.
 *  `null` si no se puede determinar (falta el enrich de git, o no hay
 *  canonical, o el applied ya ES canonical). */
export function appliedDiffersFromCanonical(
  mount: MountState | null,
): boolean | null {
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
  "awaiting_answers", "ready_review", "need_human", "failed",
]);

/** True cuando el sandbox está tomado por el auto-fixer Y el pipeline linkeado
 *  está esperando una acción humana (contestar / aprobar / mergear /
 *  reintentar). Es el disparador del chip "Necesita atención". */
export function needsHumanAttention(
  row: {
    mount: MountState | null;
    bulk: { held_by_dev_id: number | null };
    linkedFeatureJob: AuditRowFeatureJob | null;
  },
): boolean {
  const lease = row.mount?.lease ?? null;
  const heldByKind = lease?.held_by_kind ?? null;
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
 *  opcional que se pinta cuando llega. */
export function buildAuditRows(
  services: readonly ServiceLite[],
  bulkBySlug: Map<string, MountBulkRow>,
  mountBySlug: Map<string, MountState>,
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
      mount: mountBySlug.get(s.slug) ?? null,
      linkedFeatureJob: linkedFeatureJobBySlug.get(s.slug) ?? null,
    });
  }
  return rows;
}
