import { Chip } from "@heroui/chip";
import { Lightbulb } from "lucide-react";

export interface FeatureRefChipProps {
  /** plan_id del job — apunta al Plan(kind='feature_request') de origen. */
  planId: number;
  /** Tamaño del chip. Default sm. */
  size?: "sm" | "md";
}

/** Chip destacado que resalta el feature request (FR) al que hace referencia
 *  un job del pipeline. El `plan_id` de cada triage/design/feature job ES el
 *  FR de origen — este chip lo hace visible y trazable de un vistazo. */
export function FeatureRefChip({ planId, size = "sm" }: FeatureRefChipProps) {
  return (
    <Chip
      size={size}
      variant="flat"
      color="secondary"
      startContent={<Lightbulb size={12} />}
    >
      FR #{planId}
    </Chip>
  );
}
