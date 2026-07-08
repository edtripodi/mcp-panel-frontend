import { Chip } from "@heroui/chip";
import { AlertTriangle, Wrench } from "lucide-react";
import { MarkdownView } from "../../components/MarkdownView";
import type { ChatTurnState } from "./types";

export interface StreamingBubbleProps {
  turn: ChatTurnState;
}

/** Burbuja del turno en vuelo: user optimistic + assistant streaming +
 *  chips minimalistas de tool_use. Se muestra sólo cuando `turn.status !==
 *  "idle"`. Cuando el server manda `result`, el singleton resetea el turno
 *  y esta burbuja se desmonta — en paralelo el consumidor invalida el
 *  history REST y los mensajes persistidos toman su lugar. */
export function StreamingBubble({ turn }: StreamingBubbleProps) {
  const assistantText = turn.assistantChunks.join("");
  const showAssistant = assistantText.length > 0 || turn.status === "streaming";
  const showCursor = turn.status === "sending" || turn.status === "streaming";

  return (
    <div className="flex flex-col gap-3">
      {turn.userText != null && (
        <div className="flex flex-col items-end gap-1">
          <div className="max-w-[85%] md:max-w-[78%] xl:max-w-[70%] rounded-lg px-3 py-2 bg-primary-100 border border-primary-200">
            <MarkdownView source={turn.userText} />
          </div>
        </div>
      )}

      {turn.toolCalls.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {turn.toolCalls.map((tc) => (
            <Chip
              key={tc.id}
              size="sm"
              variant="flat"
              color="warning"
              startContent={<Wrench size={12} />}
            >
              {tc.label}
            </Chip>
          ))}
        </div>
      )}

      {showAssistant && (
        <div className="flex flex-col items-start gap-1">
          <div className="max-w-[85%] md:max-w-[78%] xl:max-w-[70%] rounded-lg px-3 py-2 bg-content2 border border-divider">
            {assistantText.length > 0 ? (
              <MarkdownView source={assistantText} />
            ) : (
              <p className="text-sm text-default-500 italic">
                Pensando…
              </p>
            )}
            {showCursor && (
              <span
                className="inline-block ml-1 w-2 h-4 align-middle bg-default-500 animate-pulse"
                aria-hidden
              />
            )}
          </div>
        </div>
      )}

      {turn.status === "errored" && (
        <div className="flex flex-col items-start gap-1">
          <div className="max-w-[85%] md:max-w-[78%] xl:max-w-[70%] rounded-lg px-3 py-2 bg-danger-50 border border-danger-200">
            <div className="flex items-start gap-2">
              <AlertTriangle size={14} className="text-danger shrink-0 mt-0.5" />
              <p className="text-sm text-danger-700">
                {turn.error ?? "El turno terminó con error. Reintentá con otro mensaje."}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
