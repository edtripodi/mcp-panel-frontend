import { Button } from "@heroui/button";
import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { AppTooltip } from "./ChartTooltipCard";

export interface ClaudeCodeCommandPreviewProps {
  command: string;
  /** Hint corta opcional explicando el propósito del comando. */
  helpText?: string;
}

/** Renderiza un comando MCP tool listo para pegar en Claude Code + botón
 *  para copiarlo al portapapeles. Pensado para los modales de lifecycle del
 *  panel (create_plan, close_plan, etc.) que NO ejecutamos desde el FE
 *  por directiva del backend (el FE solo consume `/api/management/*`). */
export function ClaudeCodeCommandPreview({
  command, helpText,
}: ClaudeCodeCommandPreviewProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // best-effort; clipboard puede fallar en HTTP no-secure.
    }
  };

  return (
    <div className="space-y-2">
      {helpText && (
        <p className="text-xs text-default-500">{helpText}</p>
      )}
      <pre className="text-xs bg-default-100 text-default-700 p-3 rounded-md overflow-x-auto whitespace-pre">
        {command}
      </pre>
      <div className="flex items-center gap-2">
        <AppTooltip variant="action" title="Copia el comando al portapapeles. Pegalo en Claude Code y ejecutalo para aplicar el cambio.">
          <Button
            size="sm"
            variant="flat"
            color={copied ? "success" : "primary"}
            startContent={copied ? <Check size={14} /> : <Copy size={14} />}
            onPress={handleCopy}
          >
            {copied ? "Copiado" : "Copiar comando para Claude Code"}
          </Button>
        </AppTooltip>
        {copied && (
          <span className="text-xs text-default-500">
            Pegalo en Claude Code para ejecutar.
          </span>
        )}
      </div>
    </div>
  );
}
