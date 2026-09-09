import type { BuildStatus } from "../../../api/types";

/** Color HeroUI para chips por status. `partial_failure` va WARNING (distinto
 *  de `success` y de `failed` — es "algo pusheó y algo no"). */
export function buildStatusColor(
  status: BuildStatus,
): "default" | "primary" | "success" | "warning" | "danger" {
  switch (status) {
    case "pending":         return "default";
    case "running":         return "primary";
    case "success":         return "success";
    case "partial_failure": return "warning";
    case "failed":          return "danger";
  }
}

export const BUILD_STATUS_LABEL: Record<BuildStatus, string> = {
  pending: "Pendiente",
  running: "Construyendo",
  success: "Exitoso",
  partial_failure: "Parcial",
  failed: "Fallido",
};

/** True cuando el build llegó a un estado terminal — corta el polling. */
export function isBuildTerminal(status: BuildStatus): boolean {
  return status === "success"
    || status === "partial_failure"
    || status === "failed";
}
