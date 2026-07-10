import type {
  PlanKind, PlanPendingKind, PlanPriority, PlanStatus, ScopeType,
} from "../../../api/types";

/** Vista activa de la tabla.
 *  - `all`: REST `/plans`, sin filtro de status (todo: activos + finalizados).
 *    Default y primera tab.
 *  - `active`: REST `/plans`, excluye done/fixed/cancelled.
 *  - `finalized`: REST `/plans`, solo done/fixed/cancelled.
 *  - `awaiting_human`: REST `/plans?awaiting_human=true` — solo bugs/FRs con
 *    gate humano abierto en el pipeline (design/feature awaiting_answers/ready,
 *    feature ready_review, need_human, failed). Aplica a `/feature-requests`,
 *    `/plans` y `/bugs`.
 *  - `mine_urgent`: REST `/plans?mine_only=true`. Sobre el set FE aplica:
 *    status no finalizado, NO overdue, deadline futuro ≤7d Y priority
 *    high/critical. Sort: deadline asc → priority desc.
 *  - `mine_overdue`: igual fetch que mine_urgent; FE filtra a status no
 *    finalizado Y overdue. Sort: deadline asc (más antiguo primero) →
 *    priority desc. */
export type PlansView =
  | "all" | "active" | "finalized" | "awaiting_human"
  | "mine_urgent" | "mine_overdue";

/** Statuses que cuentan como "finalizado" para el segmented control.
 *  Alineado con el criterio del BE en `GET /plans/summary_by_scope`
 *  (`finalized = status ∈ {done, cancelled, fixed}`). `answered` queda
 *  fuera: es un outcome del bot que no cierra el plan operativamente. */
export const FINALIZED_STATUSES: ReadonlySet<PlanStatus> = new Set<PlanStatus>([
  "done", "fixed", "cancelled",
]);

/** Estado de filtros de la tabla de Plans. Persistido en la URL (querystring).
 *  `view` es un "view mode" (no filtro): no se cuenta en hasActiveFilters
 *  ni rompe el badge de filtros activos. */
export interface PlansFilters {
  /** Segmented control: activos vs finalizados. */
  view: PlansView;
  /** Salto directo a un ítem puntual (#1409). String para roundtrip URL
   *  + validación numérica. Si está seteado, el resto de los filtros se
   *  bloquea visualmente (la búsqueda por ID es exacta). */
  id: string;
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
  /** Sprint linkeado al plan. String para roundtrip URL; "" = sin filtro. */
  sprint_id: string;
  /** Drill-down a sub-plans de un plan padre. String para roundtrip URL; "" = sin filtro. */
  parent_plan_id: string;
  /** Incluye todos los descendientes (recursivo) cuando hay parent_plan_id. */
  include_subplans: boolean;
  /** Rango de fechas de creación. ISO-8601 UTC; "" = sin filtro. */
  created_since: string;
  created_until: string;
  /** Rango de deadlines. ISO-8601 UTC; "" = sin filtro. */
  deadline_since: string;
  deadline_until: string;
  /** Búsqueda por título — CLIENT-SIDE (el backend no expone full-text). */
  q: string;
  /** Server-side (`?awaiting_human=true`): solo plans con acción humana
   *  pendiente en el pipeline (bugs / feature_requests). Combinable con
   *  scope/kind/etc. */
  awaiting_human: boolean;
  /** Server-side (`?pending_action=<kind>`): categoría UX del paso
   *  pendiente. "" = sin filtro. Cuando está seteado, implica
   *  `awaiting_human=true` en el server. */
  pending_action: PlanPendingKind | "";
}

export const EMPTY_FILTERS: PlansFilters = {
  view: "all",
  id: "",
  status: "",
  kinds: [],
  priority: "",
  team_role_slug: "",
  scope_type: "",
  scope_id: "",
  assignee_email: "",
  mine_only: false,
  only_top_level: false,
  sprint_id: "",
  parent_plan_id: "",
  include_subplans: false,
  created_since: "",
  created_until: "",
  deadline_since: "",
  deadline_until: "",
  q: "",
  awaiting_human: false,
  pending_action: "",
};

/** True si al menos un filtro está aplicado. Útil para mostrar botón "limpiar". */
export function hasActiveFilters(f: PlansFilters): boolean {
  return (
    f.id !== "" ||
    f.status !== "" ||
    f.kinds.length > 0 ||
    f.priority !== "" ||
    f.team_role_slug !== "" ||
    f.scope_type !== "" ||
    f.scope_id !== "" ||
    f.assignee_email !== "" ||
    f.mine_only ||
    f.only_top_level ||
    f.sprint_id !== "" ||
    f.parent_plan_id !== "" ||
    f.include_subplans ||
    f.created_since !== "" ||
    f.created_until !== "" ||
    f.deadline_since !== "" ||
    f.deadline_until !== "" ||
    f.q !== "" ||
    f.awaiting_human ||
    f.pending_action !== ""
  );
}
