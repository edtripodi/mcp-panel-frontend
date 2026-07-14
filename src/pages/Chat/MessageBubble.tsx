import { Chip } from "@heroui/chip";
import { Wrench } from "lucide-react";
import { CopyButton } from "../../components/CopyButton";
import { MarkdownView } from "../../components/MarkdownView";
import { formatDateTime } from "../Plans/utils/formatDateTime";
import type { ChatMessage } from "./types";

export interface MessageBubbleProps {
  message: ChatMessage;
}

/** Renderiza un turno de la conversación. La burbuja ocupa todo el ancho
 *  disponible del contenedor — la diferenciación entre roles se hace por
 *  color de fondo:
 *  - `user`: primary-100.
 *  - `assistant`: content2.
 *  - `tool`: default-50 + chip "tool". */
export function MessageBubble({ message }: MessageBubbleProps) {
  const isUser = message.role === "user";
  const isTool = message.role === "tool";

  const bubbleClass = isUser
    ? "bg-primary-100 border border-primary-200"
    : isTool
      ? "bg-default-50 border border-divider"
      : "bg-content2 border border-divider";

  return (
    <div className="flex flex-col gap-1">
      <div className={`w-full rounded-lg px-3 py-2 ${bubbleClass}`}>
        {isTool && (
          <Chip
            size="sm"
            variant="flat"
            color="warning"
            startContent={<Wrench size={12} />}
            className="mb-1"
          >
            tool
          </Chip>
        )}
        <MarkdownView source={message.content || "Mensaje sin contenido."} />
        {(message.tokens_in != null || message.tokens_out != null) && (
          <p className="text-[11px] text-default-400 mt-1">
            {message.tokens_in != null && (
              <span>↓ {message.tokens_in.toLocaleString("es-AR")}</span>
            )}
            {message.tokens_in != null && message.tokens_out != null && (
              <span> · </span>
            )}
            {message.tokens_out != null && (
              <span>↑ {message.tokens_out.toLocaleString("es-AR")}</span>
            )}
          </p>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 px-1">
        <p className="text-[11px] text-default-400">
          {formatDateTime(message.created_at)}
        </p>
        <CopyButton
          text={message.content ?? ""}
          ariaLabel="Copiar mensaje"
          tooltip="Copiar mensaje"
          variant="light"
        />
      </div>
    </div>
  );
}
