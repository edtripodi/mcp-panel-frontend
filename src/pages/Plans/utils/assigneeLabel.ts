import type { LocalDev, PlanLite } from "../../../api/types";

/** Resuelve qué mostrar como "assignee" del plan en la UI. El endpoint de
 *  lista no devuelve `assignee` (objeto) — sólo `assigned_dev_id` +
 *  `assigned_team_role_slug`. Para resolver el nombre del dev pasamos un
 *  mapa id → LocalDev (típicamente cacheado con TanStack Query). */
export interface AssigneeDisplay {
  /** Etiqueta principal a mostrar. */
  label: string;
  /** True si el caller es el dev asignado. */
  isSelf: boolean;
  /** Indica si el assignee es un team (vs. un dev concreto). */
  isTeam: boolean;
}

export function assigneeLabel(
  plan: PlanLite,
  devsById?: Map<number, LocalDev>,
): AssigneeDisplay | null {
  if (plan.assignee?.name) {
    return {
      label: plan.assignee.name,
      isSelf: Boolean(plan.assignee.is_self),
      isTeam: false,
    };
  }
  if (plan.assigned_dev_id != null) {
    const dev = devsById?.get(plan.assigned_dev_id);
    return {
      label: dev?.name ?? `dev #${plan.assigned_dev_id}`,
      isSelf: false,
      isTeam: false,
    };
  }
  if (plan.assigned_team_role_slug) {
    return {
      label: `team: ${plan.assigned_team_role_slug}`,
      isSelf: false,
      isTeam: true,
    };
  }
  return null;
}
