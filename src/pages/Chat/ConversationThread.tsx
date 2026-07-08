import { Skeleton } from "@heroui/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import {
  getHistorialChat,
  getListarConversaciones,
  postNuevaConversacion,
} from "../../api/chatClient";
import { chatWs } from "../../api/chatWsClient";
import { getAccessToken } from "../../auth/authClient";
import { ApiErrorMessage } from "../../components/ApiErrorMessage";
import { ChatConnectionChip } from "./ChatConnectionChip";
import { MessageBubble } from "./MessageBubble";
import { StreamingBubble } from "./StreamingBubble";
import { ThreadHeader } from "./ThreadHeader";
import { ThreadInput } from "./ThreadInput";
import type { Conversation } from "./types";

export interface ConversationThreadProps {
  /** Conversación a renderizar. `null` muestra placeholder de selección. */
  cid: number | null;
  /** Callback opcional para notificar al parent que se creó una nueva
   *  conversación desde el CTA `limit_reached` — el parent debe cambiar el
   *  cid activo al nuevo. Sin este callback, la lista se refresca pero el
   *  cid queda apuntando a la conv vieja (obfuscada). */
  onConversationCreated?: (newCid: number) => void;
}

const PAGE_SIZE = 100;

/** Hilo de mensajes + header con tier + input WS-driven.
 *  Componente agnóstico al contenedor (regla 18): el consumidor decide si
 *  vive en una página o un drawer. El singleton `chatWs` sostiene una única
 *  sesión por dev — página y drawer comparten la misma conexión. */
export function ConversationThread({
  cid,
  onConversationCreated,
}: ConversationThreadProps) {
  const qc = useQueryClient();
  const wsState = useSyncExternalStore(chatWs.subscribe, chatWs.getState);

  // El thread abre la conexión cuando lo montan con un cid activo. No
  // desconectamos al unmount: el server sostiene la sesión y sobrevive el
  // cambio de ruta / cierre del drawer (contrato: una sesión por dev_id).
  useEffect(() => {
    if (cid == null) return;
    chatWs.connect(getAccessToken);
  }, [cid]);

  const handleReconnect = () => {
    chatWs.connect(getAccessToken);
  };

  // CTA `Nueva conversación` del ThreadInput cuando el status es
  // limit_reached. Reusa el mismo endpoint que ConversationsList: el
  // backend obfusca la conv actual y devuelve la nueva. Después del OK,
  // forzamos re-handshake del WS para que el próximo `ready` traiga el
  // conversation_id nuevo (imprescindible cuando veníamos de limit_reached).
  const newConvMutation = useMutation({
    mutationFn: postNuevaConversacion,
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ["getListarConversaciones"] });
      qc.invalidateQueries({ queryKey: ["getHistorialChat"] });
      chatWs.connect(getAccessToken);
      onConversationCreated?.(created.id);
    },
  });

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

  // Streaming activo si el WS habla de ESTA misma conv y hay turno en vuelo
  // o parcial errored (para dejar visible el error hasta el próximo envío).
  const isStreamingThisConv =
    cid != null &&
    wsState.conversationId === cid &&
    wsState.turn.status !== "idle";

  // Reconciliación con REST: al completar un turno (`lastCompletedAt`
  // cambia), invalidamos history y lista de conversaciones para que el
  // mensaje persistido reemplace al streaming buffer y el `tokens_total` de
  // la conv se actualice en la lista + ThreadHeader.
  useEffect(() => {
    if (!wsState.lastCompletedAt) return;
    if (cid == null) return;
    qc.invalidateQueries({ queryKey: ["getHistorialChat"] });
    qc.invalidateQueries({ queryKey: ["getListarConversaciones"] });
  }, [wsState.lastCompletedAt, cid, qc]);

  useEffect(() => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [cid, items.length, isStreamingThisConv, wsState.turn.assistantChunks.length]);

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
      <ChatConnectionChip state={wsState} onReconnect={handleReconnect} />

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

        {isStreamingThisConv && <StreamingBubble turn={wsState.turn} />}
      </div>

      <ThreadInput
        wsState={wsState}
        cid={cid}
        onCreateNewConversation={() => newConvMutation.mutate()}
        isCreatingNew={newConvMutation.isPending}
      />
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
