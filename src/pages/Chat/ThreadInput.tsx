import { Button } from "@heroui/button";
import { Textarea } from "@heroui/input";
import { Send } from "lucide-react";
import { useEffect, useState } from "react";
import type { KeyboardEvent } from "react";
import { chatWs } from "../../api/chatWsClient";
import { useChatPrefill } from "../../contexts/ChatPrefillContext";
import type { ChatWsState, ConversationStatus } from "./types";

export interface ThreadInputProps {
  /** Estado actual del WS (viene del `useSyncExternalStore` del padre). */
  wsState: ChatWsState;
  /** Conversación abierta en el thread. `null` = **draft mode**: no hay
   *  conv server-side todavía; la crea `onFirstSend` al momento del primer
   *  envío. Si no está en draft y el `wsState.conversationId` (que devolvió
   *  el server en `ready`) no coincide con este `cid`, la conv está
   *  archivada — el server escribe sólo en la activa del dev. */
  cid: number | null;
  /** Status de la conv de la lista. Sirve para distinguir "archivada
   *  (read-only)" de "sincronizando" cuando cid != null pero no matchea
   *  el WS. Si no viene, asumimos "active". */
  conversationStatus?: ConversationStatus | null;
  /** Handler async ejecutado ANTES del `sendUser` cuando el thread está en
   *  draft mode (`cid == null`). Debe: (a) crear la conv server-side; (b)
   *  reopenear el WS para que el próximo `ready` traiga el nuevo
   *  conversation_id; (c) resolver con el id nuevo. Si falla o devuelve
   *  null, no se manda el mensaje. */
  onFirstSend?: (text: string) => Promise<number | null>;
  /** CTA "Nueva conversación" inline cuando `status === "limit_reached"`.
   *  El consumidor cablea al mutation existente. */
  onCreateNewConversation: () => void;
  /** Estado de pending del mutation "Nueva conversación" para inhabilitar
   *  el CTA mientras corre. */
  isCreatingNew: boolean;
}

/** Input del thread para enviar turnos vía WS. Placeholder dinámico según la
 *  razón del bloqueo. Enter envía; Shift+Enter agrega nueva línea. */
export function ThreadInput({
  wsState,
  cid,
  conversationStatus,
  onFirstSend,
  onCreateNewConversation,
  isCreatingNew,
}: ThreadInputProps) {
  const [text, setText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const { pendingPrefill, consumePrefill } = useChatPrefill();

  // Prefill one-shot: cuando el context deja un `pendingPrefill` (ej. el
  // usuario tocó "Contestar preguntas" en el pipeline), lo copiamos al state
  // local y lo consumimos en el mismo tick para que no se re-inyecte al
  // remount del panel.
  useEffect(() => {
    if (!pendingPrefill) return;
    setText(pendingPrefill.text);
    consumePrefill();
  }, [pendingPrefill, consumePrefill]);

  const isDraft = cid == null;
  const gate = computeGate(wsState, cid, conversationStatus ?? null, isSending);

  const send = async () => {
    if (gate.blocked) return;
    const trimmed = text.trim();
    if (!trimmed) return;

    if (isDraft) {
      if (!onFirstSend) return;
      setIsSending(true);
      try {
        const newCid = await onFirstSend(trimmed);
        if (newCid == null) return;
        const ok = chatWs.sendUser(trimmed);
        if (ok) setText("");
      } catch {
        // La UI ya muestra el error via ApiErrorMessage del mutation en el
        // parent; acá no re-alertamos.
      } finally {
        setIsSending(false);
      }
      return;
    }

    const ok = chatWs.sendUser(trimmed);
    if (ok) setText("");
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  const isLimitReached = wsState.status === "limit_reached";

  return (
    <div className="border-t border-divider bg-content1 p-3 flex-shrink-0 flex flex-col gap-2">
      {isLimitReached && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-warning-50 border border-warning-200 px-3 py-2">
          <span className="text-xs text-warning-700">
            Alcanzaste el cap de tokens de esta conversación. Creá una nueva
            para seguir chateando con contexto limpio.
          </span>
          <Button
            size="sm"
            color="primary"
            variant="flat"
            onPress={onCreateNewConversation}
            isLoading={isCreatingNew}
            isDisabled={isCreatingNew}
          >
            Nueva conversación
          </Button>
        </div>
      )}

      <div className="flex items-end gap-2">
        <Textarea
          size="sm"
          minRows={1}
          maxRows={4}
          placeholder={gate.placeholder}
          value={text}
          onValueChange={setText}
          onKeyDown={handleKeyDown}
          isDisabled={gate.blocked}
          aria-label="Mensaje al chat"
        />
        <Button
          size="sm"
          color="primary"
          isIconOnly
          onPress={send}
          isDisabled={gate.blocked || !text.trim()}
          isLoading={isSending}
          aria-label="Enviar mensaje"
        >
          <Send size={16} />
        </Button>
      </div>
    </div>
  );
}

type Gate = { blocked: boolean; placeholder: string };

function computeGate(
  state: ChatWsState,
  cid: number | null,
  conversationStatus: ConversationStatus | null,
  isSending: boolean,
): Gate {
  const isDraft = cid == null;

  if (isSending) {
    return { blocked: true, placeholder: "Creando conversación…" };
  }

  switch (state.status) {
    case "connecting":
      return { blocked: true, placeholder: "Conectando al supervisor…" };
    case "reconnecting":
      return {
        blocked: true,
        placeholder:
          state.reconnectInSec != null
            ? `Reconectando en ${state.reconnectInSec}s…`
            : "Reconectando…",
      };
    case "disconnected":
      return {
        blocked: true,
        placeholder: "Sin conexión — usá el botón Reconectar del chip.",
      };
    case "auth_failed":
      return {
        blocked: true,
        placeholder: "Sesión vencida — reintentá desde el chip.",
      };
    case "limit_reached":
      return {
        blocked: true,
        placeholder: "Cap alcanzado — creá una nueva conversación.",
      };
    case "idle":
      // En draft mode dejamos el input tipear igual — el `onFirstSend`
      // reopenea el WS y espera ready antes de mandar. En modo no-draft
      // el WS todavía no arrancó (probablemente porque `cid` recién
      // aparece), placeholder informativo.
      if (isDraft) {
        return {
          blocked: false,
          placeholder:
            "Escribí tu mensaje… La conversación se crea al enviar.",
        };
      }
      return { blocked: true, placeholder: "Chat inactivo." };
    case "ready": {
      if (isDraft) {
        return {
          blocked: false,
          placeholder:
            "Escribí tu mensaje… La conversación se crea al enviar.",
        };
      }
      const convMatches = state.conversationId === cid;
      if (!convMatches) {
        // Diferenciamos "archivada (contrato: read-only)" de "WS aún no
        // sincronizó" (transitorio, no debería persistir con reopen).
        if (conversationStatus === "obfuscated") {
          return {
            blocked: true,
            placeholder:
              "Conversación archivada — sólo lectura. Volvé a la activa o creá una nueva.",
          };
        }
        return { blocked: true, placeholder: "Sincronizando conversación…" };
      }
      if (state.turn.status === "sending" || state.turn.status === "streaming") {
        return {
          blocked: true,
          placeholder: "El asistente está respondiendo…",
        };
      }
      return {
        blocked: false,
        placeholder:
          "Escribí tu mensaje… (Enter para enviar, Shift+Enter para nueva línea)",
      };
    }
    default:
      return { blocked: true, placeholder: "Chat inactivo." };
  }
}
