import type { BeProdStatusItem } from "../../../../../api/types";
import type { ProdStatusRowTint } from "../ops/types/backendOpsUi";

/** Prioridad danger > warning > success > none.
 *
 *  Consumido por dos entry points de la tab BE (banner del detail panel +
 *  chip icon-only por minicard) y por el `BackendOpsModal` (bloque resumen).
 *  Vive en un `.ts` puro (sin JSX/HeroUI) para poder ser testeado con
 *  `node:test` sin arrastrar `@react-aria/i18n`. */
export function computeTint(item: BeProdStatusItem): ProdStatusRowTint {
  const remote = item.remote;
  const lastDeploy = remote?.last_deploy;
  const lastMig = remote?.last_migration;
  if (lastDeploy?.status === "failed") return "danger";
  if (lastMig && lastMig.ok === false) return "danger";
  if (remote === null) return "warning";
  if (lastMig && lastMig.for_current_version === false) return "warning";
  if (
    remote.current_version &&
    item.promotions?.last?.version === remote.current_version &&
    item.promotions?.last?.status === "success"
  ) {
    return "success";
  }
  return null;
}

export function tintClass(tint: ProdStatusRowTint): string {
  if (tint === "danger") return "bg-danger-50";
  if (tint === "warning") return "bg-warning-50";
  if (tint === "success") return "bg-success-50";
  return "";
}
