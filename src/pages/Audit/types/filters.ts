import type { AuditAction } from "../../../api/types";

/** Filtros server-side de `GET /api/management/audit`. El endpoint requiere
 *  `actor_id` (int) — almacenamos email en la URL y resolvemos el id contra
 *  el catálogo de devs cacheado antes de armar params. */
export interface AuditFiltersState {
  actorEmail: string;
  action: AuditAction | "";
  targetType: string;
  targetId: string;
}

export const EMPTY_AUDIT_FILTERS: AuditFiltersState = {
  actorEmail: "",
  action: "",
  targetType: "",
  targetId: "",
};

export function hasActiveAuditFilters(f: AuditFiltersState): boolean {
  return (
    f.actorEmail !== "" ||
    f.action !== "" ||
    f.targetType !== "" ||
    f.targetId !== ""
  );
}
