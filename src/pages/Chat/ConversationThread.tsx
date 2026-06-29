import { Button } from "@heroui/button";
import { Skeleton } from "@heroui/skeleton";
import { Textarea } from "@heroui/input";
import { Tooltip } from "@heroui/tooltip";
import { useQuery } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import {
  getHistorialChat,
  getListarConversaciones,
} from "../../api/chatClient";
import { ApiErrorMessage } from "../../components/ApiErrorMessage";
import { MessageBubble } from "./MessageBubble";
import { ThreadHeader } from "./ThreadHeader";
import type { Conversation } from "./types";

export interface ConversationThreadProps {
  /** Conversación a renderizar. `null` muestra placeholder de selección. */
  cid: number | null;
}

const PAGE_SIZE = 100;

/** Hilo de mensajes + header con tier + input deshabilitado (WS pendiente).
 *  Componente agnóstico al contenedor (regla 18): el consumidor decide si
 *  vive en una página o un drawer. */
export function ConversationThread({ cid }: ConversationThreadProps) {
  const historyQuery = useQuery({
    queryKey: ["getHistorialChat", cid, PAGE_SIZE],
    queryFn: () =>
      getHistorialChat({
        conversation_id: cid ?? undefined,
        page: 1,
        page_size: PAGE_SIZE,
      }),
    enabled: cid != null,
  });

  // Tokens_total se obtiene de la lista de conversaciones (no del history).
  // Pedimos una query liviana que aproveche la cache compartida — useQueryClient
  // no lo serializa porque las keys de ConversationsList incluyen
  // `includeObfuscated`, así que hacemos un fetch propio acotado al cid.
  const convListQuery = useQuery({
    queryKey: ["getListarConversaciones", { includeObfuscated: true }],
    queryFn: () => getListarConversaciones({ include_obfuscated: true }),
    enabled: cid != null,
  });

  const conversation = useMemo<Conversation | null>(() => {
    if (cid == null) return null;
    const items = convListQuery.data?.items ?? [];
    return items.find((c) => c.id === cid) ?? null;
  }, [cid, convListQuery.data]);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const items = historyQuery.data?.items ?? [];
  const hasItems = items.length > 0;

  useEffect(() => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [cid, items.length]);

  if (cid == null) {
    return (
      <div className="flex flex-col h-full">
        <ThreadHeader cid={null} tokensTotal={null} />
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center px-6 gap-2">
          <p className="text-sm text-default-500">
            Seleccioná una conversación o creá una nueva.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <ThreadHeader cid={cid} tokensTotal={conversation?.tokens_total ?? null} />

      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-3"
      >
        {historyQuery.isLoading && <ThreadSkeleton />}

        {historyQuery.isError && (
          <ApiErrorMessage error={historyQuery.error} />
        )}

        {historyQuery.isSuccess && !hasItems && (
          <p className="text-sm text-default-500 text-center py-8">
            Esta conversación está vacía.
          </p>
        )}

        {items.map((m) => (
          <MessageBubble key={m.id} message={m} />
        ))}
      </div>

      <ThreadInputDisabled />
    </div>
  );
}

function ThreadSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <Skeleton className="h-20 w-3/4 rounded-lg" />
      <Skeleton className="h-16 w-2/3 rounded-lg self-end" />
      <Skeleton className="h-24 w-3/4 rounded-lg" />
    </div>
  );
}

function ThreadInputDisabled() {
  return (
    <div className="border-t border-divider bg-content1 p-3 flex-shrink-0">
      <div className="flex items-end gap-2">
        <Textarea
          size="sm"
          minRows={1}
          maxRows={4}
          placeholder="Envío en preparación — disponible cuando se conecte el supervisor."
          isDisabled
          aria-label="Mensaje al chat"
        />
        <Tooltip content="Envío en preparación — disponible cuando se conecte el supervisor.">
          <span>
            <Button
              size="sm"
              color="primary"
              isIconOnly
              isDisabled
              aria-label="Enviar mensaje"
            >
              <Send size={16} />
            </Button>
          </span>
        </Tooltip>
      </div>
    </div>
  );
}
