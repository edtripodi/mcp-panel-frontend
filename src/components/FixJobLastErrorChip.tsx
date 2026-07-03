import { Chip, type ChipProps } from "@heroui/chip";
import { Tooltip } from "@heroui/tooltip";
import { AlertTriangle } from "lucide-react";
import { fixJobLastErrorMeta } from "../api/labels";
import type { FixJobLastError } from "../api/types";

export interface FixJobLastErrorChipProps
  extends Omit<ChipProps, "color" | "variant" | "children"> {
  lastError: FixJobLastError | string | null | undefined;
}

/** Chip compacto para señalizar el `last_error` de un FixJob. Renderea null
 *  si el fix_job no tiene error de infra clasificado. Registry de labels +
 *  color vive en `api/labels.ts` (`fixJobLastErrorMeta`) — valores nuevos
 *  del BE caen a un fallback genérico sin tocar este componente. */
export function FixJobLastErrorChip({
  lastError, ...rest
}: FixJobLastErrorChipProps) {
  const meta = fixJobLastErrorMeta(lastError);
  if (!meta) return null;
  return (
    <Tooltip
      content={meta.tooltip}
      classNames={{
        content: "max-w-xs whitespace-pre-line break-words text-xs",
      }}
    >
      <Chip
        size="sm"
        variant="flat"
        color={meta.color}
        startContent={<AlertTriangle size={12} />}
        {...rest}
      >
        {meta.label}
      </Chip>
    </Tooltip>
  );
}
