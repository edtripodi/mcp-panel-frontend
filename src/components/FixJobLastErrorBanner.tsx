import { Button } from "@heroui/button";
import { AlertTriangle, RotateCw } from "lucide-react";
import { fixJobLastErrorMeta } from "../api/labels";
import type { FixJobLastError } from "../api/types";

export interface FixJobLastErrorBannerProps {
  lastError: FixJobLastError | string | null | undefined;
  /** Callback para el CTA "Reencolar". Si no se pasa (ej. el user no tiene
   *  capability `reopen_bug`), no se renderea el botón. */
  onRequeue?: () => void;
}

/** Banner prominente para el detalle de un FixJob cuando falló por infra.
 *  Reusa el registry de `fixJobLastErrorMeta` para color/tooltip; el color
 *  del bloque se elige por el meta (`warning` para pausas recuperables,
 *  `danger` para intervención humana, `default` para desconocidos). */
export function FixJobLastErrorBanner({
  lastError, onRequeue,
}: FixJobLastErrorBannerProps) {
  const meta = fixJobLastErrorMeta(lastError);
  if (!meta) return null;

  const tone = meta.color === "danger"
    ? {
      bg: "bg-danger-50",
      border: "border-danger-200",
      icon: "text-danger",
      title: "text-danger-700",
      text: "text-danger-700",
      button: "danger" as const,
    }
    : meta.color === "warning"
      ? {
        bg: "bg-warning-50",
        border: "border-warning-200",
        icon: "text-warning",
        title: "text-warning-700",
        text: "text-warning-700",
        button: "warning" as const,
      }
      : {
        bg: "bg-default-100",
        border: "border-default-200",
        icon: "text-default-500",
        title: "text-default-700",
        text: "text-default-600",
        button: "default" as const,
      };

  return (
    <div
      className={`${tone.bg} border ${tone.border} rounded-md p-3 flex flex-wrap items-start gap-3`}
      role="alert"
      aria-label="Estado del fix job"
    >
      <AlertTriangle size={16} className={`${tone.icon} shrink-0 mt-0.5`} />
      <div className="flex-1 min-w-0 text-xs space-y-1">
        <p className={`font-medium ${tone.title}`}>{meta.label}</p>
        <p className={tone.text}>{meta.tooltip}</p>
      </div>
      {onRequeue && (
        <Button
          size="sm"
          variant="flat"
          color={tone.button}
          startContent={<RotateCw size={14} />}
          onPress={onRequeue}
        >
          Reencolar
        </Button>
      )}
    </div>
  );
}
