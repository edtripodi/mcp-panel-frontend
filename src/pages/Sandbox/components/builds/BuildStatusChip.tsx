import { Chip } from "@heroui/chip";
import {
  AlertTriangle, CheckCircle2, Clock, Loader2, XCircle,
} from "lucide-react";
import type { BuildStatus } from "../../../../api/types";
import {
  BUILD_STATUS_LABEL, buildStatusColor,
} from "../../utils/buildStatus";

export interface BuildStatusChipProps {
  status: BuildStatus;
  size?: "sm" | "md";
}

const ICON_BY_STATUS: Record<BuildStatus, React.ComponentType<{
  size?: number; className?: string;
}>> = {
  pending: Clock,
  running: Loader2,
  success: CheckCircle2,
  partial_failure: AlertTriangle,
  failed: XCircle,
};

/** Chip status del build. `running` usa `Loader2` con `animate-spin` (spinner
 *  inline en el startContent — coherente con `LastFlipRow` de `MountStatusCard`,
 *  NO mezclar HeroUI Spinner que rompe layout del chip). */
export function BuildStatusChip({ status, size = "sm" }: BuildStatusChipProps) {
  const Icon = ICON_BY_STATUS[status];
  return (
    <Chip
      size={size}
      variant="flat"
      color={buildStatusColor(status)}
      startContent={
        <Icon
          size={12}
          className={status === "running" ? "animate-spin" : undefined}
        />
      }
    >
      {BUILD_STATUS_LABEL[status]}
    </Chip>
  );
}
