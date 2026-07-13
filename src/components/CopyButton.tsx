import { Button } from "@heroui/button";
import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { AppTooltip } from "./ChartTooltipCard";

export interface CopyButtonProps {
  /** Texto que va al clipboard. Si está vacío, el botón queda deshabilitado. */
  text: string;
  /** Texto del botón. Omitir para icon-only. */
  label?: string;
  /** Aria-label cuando es icon-only o complemento descriptivo. Requerido si
   *  no se pasa `label`. */
  ariaLabel?: string;
  /** Tooltip del estado idle. Default explica la acción. */
  tooltip?: string;
  variant?: "flat" | "bordered" | "light";
  color?: "default" | "primary";
}

/** Botón estándar de "copiar al clipboard" con feedback visual (idle / copied
 *  / error). Sin toasts ni alertas globales — el feedback es local. */
export function CopyButton({
  text,
  label,
  ariaLabel,
  tooltip = "Copiar al portapapeles",
  variant = "flat",
  color = "default",
}: CopyButtonProps) {
  const [state, setState] = useState<"idle" | "copied" | "error">("idle");
  const isIconOnly = !label;
  const isDisabled = !text;

  const handleCopy = async () => {
    if (isDisabled) return;
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
      setTimeout(() => setState("idle"), 1500);
    } catch {
      setState("error");
      setTimeout(() => setState("idle"), 2000);
    }
  };

  const effectiveColor = state === "copied"
    ? "success"
    : state === "error"
      ? "danger"
      : color;
  const effectiveTooltip = state === "error"
    ? "No se pudo copiar al portapapeles"
    : state === "copied"
      ? "Copiado"
      : tooltip;
  const effectiveLabel = state === "copied" ? "Copiado" : label;

  return (
    <AppTooltip variant="action" title={effectiveTooltip}>
      <Button
        size="sm"
        variant={variant}
        color={effectiveColor}
        isIconOnly={isIconOnly}
        isDisabled={isDisabled}
        aria-label={ariaLabel ?? label ?? "Copiar al portapapeles"}
        startContent={
          !isIconOnly
            ? (state === "copied" ? <Check size={14} /> : <Copy size={14} />)
            : undefined
        }
        onPress={handleCopy}
      >
        {isIconOnly
          ? (state === "copied" ? <Check size={14} /> : <Copy size={14} />)
          : effectiveLabel}
      </Button>
    </AppTooltip>
  );
}
