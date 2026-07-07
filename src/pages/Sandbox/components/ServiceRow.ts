import type { MountBulkRow, ServiceLite } from "../../../api/types";
import type { CanonicalDiff } from "./CanonicalVsLeaseBadge";

/** Data agregada por service para el sidebar del /sandbox. Combina el
 *  catálogo (`ServiceLite`), el estado del mount (`MountBulkRow`), y
 *  campos derivados (`diff` de Fase 5, `linkedFeatureJob` para el
 *  cross-link con el pipeline). */
export interface ServiceRow {
  service: ServiceLite;
  mount: MountBulkRow | null;
  /** Diff canonical vs applied (Fase 5, gated). */
  diff?: CanonicalDiff | null;
  /** Meta del feature_job activo que cross-linkea a Pipeline. */
  linkedFeatureJob?: {
    id: number;
    plan_id: number;
    status: string;
  } | null;
}
