import { Skeleton } from "@heroui/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import {
  getHistorialChat,
  getListarConversaciones,
  postNuevaConversacion,
} from "../../api/chatClient";
import { chatWs } from "../../api/chatWsClient";
import { getAccessToken } from "../../auth/token";
import { ApiErrorMessage } from "../../components/ApiErrorMessage";
import { MessageBubble } from "./MessageBubble";
import { StreamingBubble } from "./StreamingBubble";
import { ThreadHeader } from "./ThreadHeader";
import { ThreadInput } from "./ThreadInput";
import type { Conversation } from "./types";

export interface ConversationThreadProps {
  /** Conversación a renderizar. Semántica:
   *  - `number`: conv existente (activa o archivada).
   *  - `null` + `isDraft=false`: placeholder "seleccioná una".
   *  - `null` + `isDraft=true`: **draft mode** — thread vacío con input listo;
   *    la conv se crea server-side al primer send.
   *  El caso `null` sin draft mantiene el comportamiento previo. */
  cid: number | null;
  /** Si true, `cid` viene null y renderea thread + input listos para escribir
   *  (draft mode). El caller sale del draft al recibir `onConversationCreated`. */
  isDraft?: boolean;
  /** Callback opcional para notificar al parent que se creó una nueva
   *  conversación. Dos casos: (a) CTA `limit_reached`; (b) primer send en
   *  draft mode. El parent debe cambiar el cid activo al nuevo. */
  onConversationCreated?: (newCid: number) => void;
}

const PAGE_SIZE = 100;

/** Hilo de mensajes + header con tier + input WS-driven.
 *  Componente agnóstico al contenedor (regla 18): el consumidor decide si
 *  vive en una página o un drawer. El singleton `chatWs` sostiene una única
 *  sesión por dev — página y drawer comparten la misma conexión. */
export function ConversationThread({
  cid,
  isDraft = false,
  onConversationCreated,
}: ConversationThreadProps) {
  const qc = useQueryClient();
  const wsState = useSyncExternalStore(chatWs.subscribe, chatWs.getState);

  // El thread abre la conexión cuando lo montan con un cid activo o cuando
  // entra en draft mode (el input necesita WS ready para poder mandar). No
  // desconectamos al unmount: el server sostiene la sesión y sobrevive el
  // cambio de ruta / cierre del drawer (contrato: una sesión por dev_id).
  useEffect(() => {
    if (cid == null && !isDraft) return;
    chatWs.connect(getAccessToken);
  }, [cid, isDraft]);

  const handleReconnect = () => {
    chatWs.connect(getAccessToken);
  };

  // Mutation compartido por dos caminos donde SÍ queremos crear una conv
  // nueva eager (obfuscando la activa previa server-side):
  //   1. CTA `Nueva conversación` del ThreadInput cuando `limit_reached`.
  //   2. Botón "Archivar y empezar fresco" del ThreadHeader.
  // Después del OK, forzamos re-handshake del WS (`reopen` — no `connect`,
  // que es idempotente) para que el próximo `ready` traiga el
  // conversation_id nuevo. La sesión WS server-side cachea el id por hasta
  // 60s (TTL de detach), así que la UI puede quedar "sincronizando" un rato
  // — el modal del header advierte al usuario.
  const newConvMutation = useMutation({
    mutationFn: postNuevaConversacion,
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ["getListarConversaciones"] });
      qc.invalidateQueries({ queryKey: ["getHistorialChat"] });
      chatWs.reopen(getAccessToken).catch(() => {
        /* el chip mostrará el estado */
      });
      onConversationCreated?.(created.id);
    },
  });

  // Handler del PRIMER envío en draft mode. El contrato del server es "una
  // conv activa por dev": el WS `ready` ya nos dice cuál es (`conversationId`).
  // NO llamamos `postNuevaConversacion` acá — la sesión WS cachea el conv id
  // por 60s post-detach (ver ViewContainerDoc `mcp::management_http::chat`
  // §"WS lifecycle & reconnect"), así que un reopen dentro de ese TTL nos
  // devuelve la conv vieja y el primer send se pierde en la obfuscada. En su
  // lugar mandamos al `state.conversationId` actual — si estaba vacío
  // (caso típico), efectivamente ES el chat nuevo. Para "archivar la actual
  // y empezar fresco" hace falta una acción explícita separada (no
  // implementada acá — el user pidió solamente "no crear conv vacía al
  // click").
  const handleFirstSend = useCallback(async (): Promise<number | null> => {
    try {
      await chatWs.waitFor(
        (s) => s.status === "ready" && s.conversationId != null,
      );
      const activeCid = chatWs.getState().conversationId;
      if (activeCid == null) return null;
      onConversationCreated?.(activeCid);
      return activeCid;
    } catch {
      return null;
    }
  }, [onConversationCreated]);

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

  if (cid == null && !isDraft) {
    return (
      <div className="flex flex-col h-full">
        <ThreadHeader
          cid={null}
          tokensTotal={null}
          wsState={wsState}
          onReconnect={handleReconnect}
        />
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
      <ThreadHeader
        cid={cid}
        tokensTotal={conversation?.tokens_total ?? null}
        wsState={wsState}
        onReconnect={handleReconnect}
        onArchiveAndFresh={
          cid != null ? () => newConvMutation.mutate() : undefined
        }
        isArchivingAndFreshing={newConvMutation.isPending}
        archiveAndFreshError={
          newConvMutation.isError ? newConvMutation.error : undefined
        }
      />

      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-3"
      >
        {cid == null && isDraft && (
          <p className="text-sm text-default-500 text-center py-8">
            Nueva conversación — escribí tu mensaje para arrancar.
          </p>
        )}

        {cid != null && historyQuery.isLoading && <ThreadSkeleton />}

        {cid != null && historyQuery.isError && (
          <ApiErrorMessage error={historyQuery.error} />
        )}

        {cid != null && historyQuery.isSuccess && !hasItems && (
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
        conversationStatus={conversation?.status ?? null}
        onFirstSend={isDraft ? handleFirstSend : undefined}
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
