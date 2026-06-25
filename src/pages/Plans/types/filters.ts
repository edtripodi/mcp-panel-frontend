import type {
  PlanKind, PlanPriority, PlanStatus, ScopeType,
} from "../../../api/types";

/** Vista activa de la tabla.
 *  - `all`: REST `/plans`, sin filtro de status (todo: activos + finalizados).
 *    Default y primera tab.
 *  - `active`: REST `/plans`, excluye done/fixed/cancelled.
 *  - `finalized`: REST `/plans`, solo done/fixed/cancelled.
 *  - `mine_urgent`: REST `/plans?mine_only=true`. Sobre el set FE aplica:
 *    status no finalizado, NO overdue, deadline futuro ≤7d Y priority
 *    high/critical. Sort: deadline asc → priority desc.
 *  - `mine_overdue`: igual fetch que mine_urgent; FE filtra a status no
 *    finalizado Y overdue. Sort: deadline asc (más antiguo primero) →
 *    priority desc. */
export type PlansView =
  | "all" | "active" | "finalized" | "mine_urgent" | "mine_overdue";

/** Statuses que cuentan como "finalizado" para el segmented control. */
export const FINALIZED_STATUSES: ReadonlySet<PlanStatus> = new Set<PlanStatus>([
  "done", "fixed", "cancelled",
]);

/** Estado de filtros de la tabla de Plans. Persistido en la URL (querystring).
 *  `view` es un "view mode" (no filtro): no se cuenta en hasActiveFilters
 *  ni rompe el badge de filtros activos. */
export interface PlansFilters {
  /** Segmented control: activos vs finalizados. */
  view: PlansView;
  /** Single-value server-side. Si "" no filtra. */
  status: PlanStatus | "";
  /** Multi server-side vía `kind_in`. Vacío = sin filtro. */
  kinds: PlanKind[];
  /** Single-value server-side. Si "" no filtra. */
  priority: PlanPriority | "";
  /** Slug del team_role asignado al plan. Server-side via `team_role_slugs`. */
  team_role_slug: string;
  /** Scope: type + id. Ambos vacíos = sin filtro. Si scope_type=global, scope_id queda "*". */
  scope_type: ScopeType | "";
  scope_id: string;
  /** Email del assignee. Server-side. */
  assignee_email: string;
  /** Solo plans del caller (author o assignee). */
  mine_only: boolean;
  /** Excluye sub-plans (parent_plan_id != null). */
  only_top_level: boolean;
  /** Búsqueda por título — CLIENT-SIDE (el backend no expone full-text). */
  q: string;
}

export const EMPTY_FILTERS: PlansFilters = {
  view: "all",
  status: "",
  kinds: [],
  priority: "",
  team_role_slug: "",
  scope_type: "",
  scope_id: "",
  assignee_email: "",
  mine_only: false,
  only_top_level: false,
  q: "",
};

/** True si al menos un filtro está aplicado. Útil para mostrar botón "limpiar". */
export function hasActiveFilters(f: PlansFilters): boolean {
  return (
    f.status !== "" ||
    f.kinds.length > 0 ||
    f.priority !== "" ||
    f.team_role_slug !== "" ||
    f.scope_type !== "" ||
    f.scope_id !== "" ||
    f.assignee_email !== "" ||
    f.mine_only ||
    f.only_top_level ||
    f.q !== ""
  );
}
