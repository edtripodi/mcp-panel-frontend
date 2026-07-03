import { Button } from "@heroui/button";
import { AlertTriangle, ChevronDown, ChevronUp, RotateCw } from "lucide-react";
import { useState } from "react";
import { fixJobLastErrorMeta } from "../api/labels";
import type { FixJobLastError } from "../api/types";
import { CopyButton } from "./CopyButton";

export interface FixJobLastErrorBannerProps {
  lastError: FixJobLastError | string | null | undefined;
  /** Callback para el CTA "Reencolar". Si no se pasa (ej. el user no tiene
   *  capability `reopen_bug`), no se renderea el botón. */
  onRequeue?: () => void;
}

interface FormattedBotMessage {
  /** Prosa humana extraída del inicio del mensaje del bot. Siempre presente
   *  (fallback: el raw entero si no se detecta boundary de dump). */
  prose: string;
  /** Dump técnico opcional — cuando el BE concatena la sesión de Claude
   *  (`stop_reason`, `session_id`, `usage`, ...) al final del `end_turn`
   *  text del bot, lo aislamos para mostrarlo en su propio bloque. */
  rawDump: string | null;
}

/** Extrae la parte humana del mensaje libre del bot y aísla el dump técnico
 *  que a veces viene pegado al final (payload serializado de la sesión de
 *  Claude Code). Heurístico — busca markers estables del schema del dump. */
function formatBotMessage(raw: string): FormattedBotMessage {
  const cleaned = raw
    .replace(/\\r\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\\t/g, "  ")
    .replace(/\\"/g, "\"")
    .trim();

  const BOUNDARY_RE = /["']?\s*,\s*"(stop_reason|session_id|total_cost_usd|usage|iterations|permission_denials|modelUsage|inputTokens|outputTokens|cacheReadInputTokens|cacheCreationInputTokens|type|speed)"\s*:/;
  const match = cleaned.match(BOUNDARY_RE);
  if (!match || match.index == null) {
    return { prose: cleaned, rawDump: null };
  }
  const prose = cleaned
    .slice(0, match.index)
    .replace(/[\s"',]+$/, "")
    .trim();
  const rawDump = cleaned
    .slice(match.index)
    .replace(/^["']?\s*,\s*/, "")
    .trim();
  return {
    prose: prose || cleaned,
    rawDump: rawDump || null,
  };
}

/** Banner prominente para el detalle de un FixJob cuando falló por infra.
 *  Reusa el registry de `fixJobLastErrorMeta` para color/tooltip; el color
 *  del bloque se elige por el meta (`warning` para pausas recuperables,
 *  `danger` para intervención humana, `default` para desconocidos). Si el
 *  meta trae `detail` (raw del BE), se ofrece un colapsable con la prosa
 *  formateada + un botón de copiar y un sub-toggle para el dump técnico. */
export function FixJobLastErrorBanner({
  lastError, onRequeue,
}: FixJobLastErrorBannerProps) {
  const meta = fixJobLastErrorMeta(lastError);
  const [detailOpen, setDetailOpen] = useState(false);
  const [dumpOpen, setDumpOpen] = useState(false);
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

  const formatted = meta.detail ? formatBotMessage(meta.detail) : null;

  return (
    <div
      className={`${tone.bg} border ${tone.border} rounded-md p-3 overflow-hidden`}
      role="alert"
      aria-label="Estado del fix job"
    >
      <div className="flex flex-wrap items-start gap-3 min-w-0">
        <AlertTriangle size={16} className={`${tone.icon} shrink-0 mt-0.5`} />
        <div className="flex-1 min-w-0 text-xs space-y-1">
          <p className={`font-medium ${tone.title} break-words`}>
            {meta.label}
          </p>
          <p className={`${tone.text} break-words`}>{meta.tooltip}</p>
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

      {formatted && meta.detail && (
        <div className={`mt-3 pt-3 border-t ${tone.border}`}>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDetailOpen((v) => !v)}
              aria-expanded={detailOpen}
              className={`inline-flex items-center gap-1 text-xs ${tone.text} hover:underline focus:outline-none focus-visible:underline`}
            >
              {detailOpen
                ? <ChevronUp size={12} />
                : <ChevronDown size={12} />}
              {detailOpen ? "Ocultar mensaje del bot" : "Ver mensaje del bot"}
            </button>
            <div className="ml-auto">
              <CopyButton
                text={meta.detail}
                ariaLabel="Copiar mensaje del bot al portapapeles"
                tooltip="Copiar mensaje del bot"
                variant="light"
              />
            </div>
          </div>

          {detailOpen && (
            <div className="mt-2 space-y-2">
              <div className="rounded-md border border-default-200 bg-content1 p-3 text-xs leading-relaxed text-default-700 whitespace-pre-wrap break-words">
                {formatted.prose}
              </div>
              {formatted.rawDump && (
                <div>
                  <button
                    type="button"
                    onClick={() => setDumpOpen((v) => !v)}
                    aria-expanded={dumpOpen}
                    className="inline-flex items-center gap-1 text-[11px] text-default-500 hover:underline focus:outline-none focus-visible:underline"
                  >
                    {dumpOpen
                      ? <ChevronUp size={11} />
                      : <ChevronDown size={11} />}
                    {dumpOpen
                      ? "Ocultar dump técnico"
                      : "Ver dump técnico (sesión del bot)"}
                  </button>
                  {dumpOpen && (
                    <pre
                      className="mt-1.5 max-h-56 overflow-y-auto overflow-x-hidden whitespace-pre-wrap break-all rounded-md border border-default-200 bg-default-50 p-2 text-[10.5px] leading-relaxed font-mono text-default-600"
                      aria-label="Dump técnico crudo de la sesión del bot"
                    >
                      {formatted.rawDump}
                    </pre>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
