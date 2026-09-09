import { Chip } from "@heroui/chip";
import { AlertTriangle, CheckCircle2, MinusCircle, XCircle } from "lucide-react";
import type { RecreateKind } from "../../../../../api/types";

// Re-export para que los consumers importen todo desde un solo sitio.
// La lógica pura (`computeTint` + `tintClass`) vive en `.ts` sin JSX para
// poder ser testeada sin arrastrar HeroUI/react-aria.
export { computeTint, tintClass } from "./prodStatusTint";

interface MigrateModeChipProps {
  autoMigrate: boolean;
  mode: string | null;
  remote: boolean;
}

export function MigrateModeChip({ autoMigrate, mode, remote }: MigrateModeChipProps) {
  if (!remote) return <span className="text-default-400">—</span>;
  if (!autoMigrate || mode === "off") {
    return (
      <Chip size="sm" variant="flat" color="default" className="text-[11px]">
        off
      </Chip>
    );
  }
  return (
    <Chip size="sm" variant="flat" color="primary" className="text-[11px]">
      on · {mode ?? "?"}
    </Chip>
  );
}

interface LastMigrationCellProps {
  mig: {
    ok: boolean;
    for_current_version: boolean;
    at: string;
    version: string;
  } | null;
}

export function LastMigrationCell({ mig }: LastMigrationCellProps) {
  if (mig === null) {
    return (
      <span className="inline-flex items-center gap-1 text-default-400">
        <MinusCircle size={12} /> nunca
      </span>
    );
  }
  if (!mig.ok) {
    return (
      <span className="inline-flex items-center gap-1 text-danger-700">
        <XCircle size={12} /> falló
      </span>
    );
  }
  if (!mig.for_current_version) {
    return (
      <span className="inline-flex items-center gap-1 text-warning-700">
        <AlertTriangle size={12} /> versión previa
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-success-700">
      <CheckCircle2 size={12} /> ok
    </span>
  );
}

interface LastDeployCellProps {
  status: string | null;
  recreate: RecreateKind | null;
}

function recreateColor(kind: RecreateKind | null): "primary" | "warning" | "secondary" | "default" {
  if (kind === "migrate") return "warning";
  if (kind === "restart") return "secondary";
  if (kind === "deploy" || kind === "rolling") return "primary";
  return "default";
}

export function LastDeployCell({ status, recreate }: LastDeployCellProps) {
  if (!status) return <span className="text-default-400">—</span>;
  return (
    <div className="flex items-center gap-1">
      {recreate && (
        <Chip
          size="sm"
          variant="flat"
          color={recreateColor(recreate)}
          className="text-[10px] h-5"
        >
          {recreate}
        </Chip>
      )}
      <Chip
        size="sm"
        variant="flat"
        color={
          status === "success"
            ? "success"
            : status === "failed"
              ? "danger"
              : status === "running" || status === "requested"
                ? "warning"
                : "default"
        }
        className="text-[10px] h-5"
      >
        {status}
      </Chip>
    </div>
  );
}
