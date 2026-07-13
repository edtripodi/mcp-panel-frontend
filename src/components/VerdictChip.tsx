import { Chip } from "@heroui/chip";
import {
  featureVerdictColor, featureVerdictKeyLabel, featureVerdictLabel,
} from "../api/labels";
import type { FeatureVerdict } from "../api/types";
import { AppTooltip } from "./ChartTooltipCard";

export interface VerdictChipProps {
  /** Slug del validator del executor (`diff`, `conventions`,
   *  `e2e_feature`, `blast_radius`, `security` para el feature;
   *  `design_fidelity`, `e2e_design` para el diseño). Permisivo con
   *  validators nuevos: cae a title-case del slug si no está mapeado. */
  validatorKey: string;
  /** Estado del veredicto (`pass`/`review`/`fail`/…). */
  state: FeatureVerdict | null | undefined;
  /** Detalle libre del validator; se muestra en tooltip. */
  detail?: string | null;
  /** Ronda en la que se emitió el veredicto (opcional; el 0 no se sufija). */
  round?: number | null;
}

/** Chip de un veredicto estructurado del feature-executor. Color por
 *  resultado (pass=success / review=warning / fail=danger). */
export function VerdictChip({
  validatorKey, state, detail, round,
}: VerdictChipProps) {
  const label = featureVerdictKeyLabel(validatorKey);
  const stateLabel = featureVerdictLabel(state);
  const roundSuffix = typeof round === "number" && round > 0
    ? ` · r${round}` : "";
  const tooltipBase = `${label}: ${stateLabel}${roundSuffix}`;
  const tooltipContent = detail?.trim()
    ? `${tooltipBase}\n${detail.trim()}`
    : tooltipBase;
  return (
    <AppTooltip variant="action" title={tooltipContent}>
      <Chip size="sm" variant="flat" color={featureVerdictColor(state)}>
        {label}: {stateLabel}
      </Chip>
    </AppTooltip>
  );
}
