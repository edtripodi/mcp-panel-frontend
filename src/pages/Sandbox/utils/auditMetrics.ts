import type { AuditRow } from "./auditRows";
import { needsHumanAttention, pickHeadGit } from "./auditRows";

/** Agregados que alimentan la KPI strip del dashboard de auditoría. */
export interface AuditMetrics {
  /** Total de rows visibles (post-filtro por ACL). */
  total: number;
  /** Con `lease.held === true`. */
  withLease: number;
  /** Sub-conteos por `held_by_kind`. */
  heldByDev: number;
  heldByAutofix: number;
  /** Con `queue_length > 0`. */
  withQueue: number;
  /** Con al menos un worktree `git.dirty === true`. */
  withDirty: number;
  /** Con `linkedFeatureJob != null` (feature_job vivo apuntando al service). */
  withPipeline: number;
  /** Con `lease.expires_in_sec != null && expires_in_sec <= 60`. Heurística
   *  de "está por vencer" — sirve como health rojo. */
  expiringSoon: number;
  /** Con `needsHumanAttention(row) === true`: autofix + pipeline en gate
   *  humano abierto (awaiting_answers / ready_review / need_human / failed). */
  needsAttention: number;
}

const EXPIRING_SOON_THRESHOLD_SEC = 60;

/** Calcula los agregados a partir de las rows visibles. Se recompone en cada
 *  render (memo en el caller) — el volumen es acotado (<50 rows). */
export function computeAuditMetrics(rows: readonly AuditRow[]): AuditMetrics {
  let withLease = 0;
  let heldByDev = 0;
  let heldByAutofix = 0;
  let withQueue = 0;
  let withDirty = 0;
  let withPipeline = 0;
  let expiringSoon = 0;
  let needsAttention = 0;

  for (const row of rows) {
    const lease = row.mount?.lease ?? null;
    const heldByKind = lease?.held_by_kind ?? null;
    const held = lease?.held ?? row.bulk.held_by_dev_id != null;
    if (held) {
      withLease++;
      if (heldByKind === "autofix") heldByAutofix++;
      else if (heldByKind === "dev") heldByDev++;
      const expires = lease?.expires_in_sec ?? row.bulk.expires_in_sec ?? null;
      if (expires != null && expires <= EXPIRING_SOON_THRESHOLD_SEC) {
        expiringSoon++;
      }
    }
    if (row.bulk.queue_length > 0) withQueue++;
    const git = pickHeadGit(row.mount);
    if (git?.dirty) withDirty++;
    if (row.linkedFeatureJob) withPipeline++;
    if (needsHumanAttention(row)) needsAttention++;
  }

  return {
    total: rows.length,
    withLease,
    heldByDev,
    heldByAutofix,
    withQueue,
    withDirty,
    withPipeline,
    expiringSoon,
    needsAttention,
  };
}

/** Aplica los filtros al set completo antes de mostrarlo en la tabla. La
 *  búsqueda hace `includes` case-insensitive sobre: slug / name / stack /
 *  branch (git.ref) / holder-name (dev's name resuelto acá vía `resolveHolderName`) /
 *  commit subject. */
export function filterAuditRows(
  rows: readonly AuditRow[],
  filters: {
    search: string;
    onlyWithLease: boolean;
    onlyAutofix: boolean;
    onlyDirty: boolean;
    onlyWithPipeline: boolean;
  },
  resolveHolderName: (row: AuditRow) => string | null,
): AuditRow[] {
  const needle = filters.search.trim().toLowerCase();
  return rows.filter((row) => {
    const lease = row.mount?.lease ?? null;
    const held = lease?.held ?? row.bulk.held_by_dev_id != null;
    const heldByKind = lease?.held_by_kind ?? null;
    const git = pickHeadGit(row.mount);

    if (filters.onlyWithLease && !held) return false;
    if (filters.onlyAutofix && heldByKind !== "autofix") return false;
    if (filters.onlyDirty && !git?.dirty) return false;
    if (filters.onlyWithPipeline && !row.linkedFeatureJob) return false;

    if (needle) {
      const holderName = resolveHolderName(row) ?? "";
      const haystack = [
        row.service.slug,
        row.service.name ?? "",
        row.service.stack ?? "",
        git?.ref ?? "",
        git?.head_subject ?? "",
        holderName,
      ].join(" ").toLowerCase();
      if (!haystack.includes(needle)) return false;
    }

    return true;
  });
}
