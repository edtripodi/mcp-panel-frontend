import { Button } from "@heroui/button";
import { Textarea } from "@heroui/input";
import { Send } from "lucide-react";
import { useEffect, useState } from "react";
import type { KeyboardEvent } from "react";
import { chatWs } from "../../api/chatWsClient";
import { useChatPrefill } from "../../contexts/ChatPrefillContext";
import type { ChatWsState } from "./types";

export interface ThreadInputProps {
  /** Estado actual del WS (viene del `useSyncExternalStore` del padre). */
  wsState: ChatWsState;
  /** Conversación abierta en el thread. El input queda bloqueado si el
   *  `wsState.conversationId` (que devolvió el server en `ready`) todavía no
   *  coincide con este `cid` — evita mandar al conv equivocado durante la
   *  transición de selección. */
  cid: number;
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
  onCreateNewConversation,
  isCreatingNew,
}: ThreadInputProps) {
  const [text, setText] = useState("");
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

  const gate = computeGate(wsState, cid);

  const send = () => {
    if (gate.blocked) return;
    if (!text.trim()) return;
    const ok = chatWs.sendUser(text);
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
          aria-label="Enviar mensaje"
        >
          <Send size={16} />
        </Button>
      </div>
    </div>
  );
}

type Gate = { blocked: boolean; placeholder: string };

function computeGate(state: ChatWsState, cid: number): Gate {
  // La conv que reportó el server (via `ready`) puede diferir del cid del
  // thread si el user acaba de crear una nueva y el WS aún no reautenticó.
  // Bloqueamos hasta que coincidan.
  const convMatches =
    state.conversationId != null && state.conversationId === cid;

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
      return { blocked: true, placeholder: "Chat inactivo." };
    case "ready": {
      if (!convMatches) {
        return {
          blocked: true,
          placeholder: "Sincronizando conversación…",
        };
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
