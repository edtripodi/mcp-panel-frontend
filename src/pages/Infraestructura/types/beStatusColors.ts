import type { BeDeployStatus } from "../../../api/types";

/** Colores HeroUI para chips de status BE. Extract compartido entre
 *  Sbx/BE y Prod/BE — regla OCP: dos consumidores justifican el extract,
 *  no duplicación local. */

export type ChipColor =
  | "success"
  | "danger"
  | "primary"
  | "default"
  | "warning";

/** Status del último deploy de un backend en producción. */
export const DEPLOY_STATUS_COLOR: Record<BeDeployStatus, ChipColor> = {
  success: "success",
  failed: "danger",
  request_failed: "danger",
  cancelled: "default",
  running: "primary",
  requested: "warning",
};

/** `held_by_kind` del mount para pintar el chip del lease. Valores
 *  observados hoy: `free` (sin holder), `dev` (humano), `autofix` (bot),
 *  `self` (el propio caller). Backends viejos pueden emitir otras strings. */
export function mountLeaseColor(
  heldByKind: string | null | undefined,
): ChipColor {
  if (!heldByKind || heldByKind === "free") return "default";
  if (heldByKind === "dev" || heldByKind === "self") return "primary";
  if (heldByKind === "autofix") return "warning";
  return "default";
}
