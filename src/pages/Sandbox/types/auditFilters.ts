/** Filtros de la vista `/sandbox?view=pipeline` (audit dashboard). Todos
 *  client-side: la data cabe entera en memoria porque el set de servicios es
 *  chico (<50) y ya viene bulk. Persisten en la querystring del panel para
 *  deep-link. */
export interface SandboxAuditFilters {
  /** Full-text sobre slug / branch / holder-name / commit subject. */
  search: string;
  /** Solo sandboxes con `lease.held === true`. */
  onlyWithLease: boolean;
  /** Solo `held_by_kind === "autofix"`. */
  onlyAutofix: boolean;
  /** Solo worktrees con `git.dirty === true`. */
  onlyDirty: boolean;
  /** Solo sandboxes con un feature_job en curso apuntando a su service_slug. */
  onlyWithPipeline: boolean;
}

export const EMPTY_AUDIT_FILTERS: SandboxAuditFilters = {
  search: "",
  onlyWithLease: false,
  onlyAutofix: false,
  onlyDirty: false,
  onlyWithPipeline: false,
};

/** True si al menos un filtro (search o toggle) está aplicado. Útil para
 *  el botón "Limpiar filtros". */
export function hasActiveAuditFilters(f: SandboxAuditFilters): boolean {
  return (
    f.search !== ""
    || f.onlyWithLease
    || f.onlyAutofix
    || f.onlyDirty
    || f.onlyWithPipeline
  );
}
