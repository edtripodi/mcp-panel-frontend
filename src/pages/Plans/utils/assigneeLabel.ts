import type { LocalDev, PlanLite } from "../../../api/types";
import { resolveDevLabel } from "../../../components/DevName";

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
  if (plan.assignee || plan.assigned_dev_id != null) {
    return resolveDevLabel({
      actor: plan.assignee,
      devId: plan.assigned_dev_id,
      devsById,
      placeholder: "Dev desconocido",
    });
  }
  if (plan.assigned_team_role_slug) {
    return {
      label: `Equipo: ${plan.assigned_team_role_slug}`,
      isSelf: false,
      isTeam: true,
    };
  }
  return null;
}
