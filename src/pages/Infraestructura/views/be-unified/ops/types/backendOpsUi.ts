import type { BeProdStatusItem } from "../../../../../../api/types";

/** Estado consolidado del `BackendOpsModal` (Fase 3 del refactor Operativa
 *  → BE). Un solo `useState` a nivel `BeUnifiedView` para todos los modos —
 *  single-modal-state pattern (`estructura-logica` §16).
 *
 *  `menu` es el estado idle del modal padre (bloque resumen + tabs + 3
 *  acciones). Los otros tres montan el sub-modal correspondiente **sobre**
 *  el padre — HeroUI apila y el padre no se desmonta. */
export type BackendOpsModalState =
  | { kind: "menu"; item: BeProdStatusItem }
  | { kind: "migrate"; item: BeProdStatusItem }
  | { kind: "restart"; item: BeProdStatusItem }
  | { kind: "exec"; item: BeProdStatusItem };

/** Progress modal orquestado desde el shell — reutiliza
 *  `BeDeployProgressModal` (poll de `getBeDeploy(slug, remoteDeployId)`). */
export interface ProgressModalState {
  serviceSlug: string;
  remoteDeployId: number;
  opKind: "migrate" | "restart" | "exec";
}

/** Row-tint por prioridad danger > warning > success > none. */
export type ProdStatusRowTint = "danger" | "warning" | "success" | null;
