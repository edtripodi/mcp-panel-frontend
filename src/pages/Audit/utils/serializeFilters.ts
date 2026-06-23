import type { AuditAction } from "../../../api/types";
import { AUDIT_ACTION_VALUES } from "../../../api/types";
import {
  EMPTY_AUDIT_FILTERS, type AuditFiltersState,
} from "../types/filters";

const ACTIONS_RO = AUDIT_ACTION_VALUES as readonly string[];

export function filtersFromUrl(sp: URLSearchParams): AuditFiltersState {
  const rawAction = sp.get("action") ?? "";
  return {
    actorEmail: sp.get("actor") ?? "",
    action: ACTIONS_RO.includes(rawAction) ? (rawAction as AuditAction) : "",
    targetType: sp.get("target_type") ?? "",
    targetId: sp.get("target_id") ?? "",
  };
}

export function filtersToUrl(f: AuditFiltersState): URLSearchParams {
  const sp = new URLSearchParams();
  if (f.actorEmail) sp.set("actor", f.actorEmail);
  if (f.action) sp.set("action", f.action);
  if (f.targetType) sp.set("target_type", f.targetType);
  if (f.targetId) sp.set("target_id", f.targetId);
  return sp;
}

/** Args para `GET /api/management/audit`. `actorEmail` debe haberse
 *  convertido a `actorId` antes (lookup contra /devs). */
export function filtersToServerParams(
  f: AuditFiltersState, actorId: number | null,
): Record<string, string | number> {
  const params: Record<string, string | number> = {};
  if (actorId != null) params.actor_id = actorId;
  if (f.action) params.action = f.action;
  if (f.targetType) params.target_type = f.targetType;
  if (f.targetId) params.target_id = f.targetId;
  return params;
}

export { EMPTY_AUDIT_FILTERS };
