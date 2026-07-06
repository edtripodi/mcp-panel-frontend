import { Chip } from "@heroui/chip";
import { Tooltip } from "@heroui/tooltip";
import {
  FEATURE_VERDICT_DIMENSION_LABELS, featureVerdictColor, featureVerdictLabel,
} from "../api/labels";
import type { FeatureVerdict } from "../api/types";

export interface VerdictChipProps {
  /** Dimensión del veredicto del executor: V1 diff · V2 E2E · V3 seguridad. */
  dimension: "diff" | "e2e" | "security";
  verdict: FeatureVerdict | null | undefined;
}

/** Chip de un veredicto estructurado del feature-executor. Color por
 *  resultado (pass=success / review=warning / fail=danger). */
export function VerdictChip({ dimension, verdict }: VerdictChipProps) {
  const dimLabel = FEATURE_VERDICT_DIMENSION_LABELS[dimension];
  const verdictLabel = featureVerdictLabel(verdict);
  return (
    <Tooltip content={`${dimLabel}: ${verdictLabel}`}>
      <Chip size="sm" variant="flat" color={featureVerdictColor(verdict)}>
        {dimLabel}: {verdictLabel}
      </Chip>
    </Tooltip>
  );
}
