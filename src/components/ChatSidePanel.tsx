import { Button } from "@heroui/button";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ExternalLink, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { postNuevaConversacion } from "../api/chatClient";
import { chatWs } from "../api/chatWsClient";
import { getAccessToken } from "../auth/token";
import { useChatPrefill } from "../contexts/ChatPrefillContext";
import { ChatJobContextCard } from "../pages/Chat/ChatJobContextCard";
import { ConversationsList } from "../pages/Chat/ConversationsList";
import { ConversationThread } from "../pages/Chat/ConversationThread";
import { AppTooltip } from "./ChartTooltipCard";

export interface ChatSidePanelProps {
  onClose: () => void;
}

type PanelView = "list" | "thread";

/** Panel dockeado a la derecha del body, coexistiendo con el contenido de la
 *  página (no es un Drawer con backdrop). Modelo de navegación **master → detail**:
 *  la vista por default es `"list"` para que abrir el panel no continúe la
 *  última conversación por accidente — el user elige explícitamente (crear
 *  nueva o abrir una existente). Excepción: si viene un `pendingPrefill`
 *  (ej. "Contestar preguntas" desde el pipeline), auto-creamos una conv
 *  nueva y saltamos al thread para que el prefill aterrice ahí y no en la
 *  conversación vieja. No comparte estado con la página `/chat` — su `cid`
 *  es local al panel. */
export function ChatSidePanel({ onClose }: ChatSidePanelProps) {
  const qc = useQueryClient();
  const [cid, setCid] = useState<number | null>(null);
  const [view, setView] = useState<PanelView>("list");
  const [includeObfuscated, setIncludeObfuscated] = useState(true);
  const { activeJobContext, clearJobContext, pendingPrefill } = useChatPrefill();

  const prefillNewConvMutation = useMutation({
    mutationFn: postNuevaConversacion,
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ["getListarConversaciones"] });
      qc.invalidateQueries({ queryKey: ["getHistorialChat"] });
      chatWs.connect(getAccessToken);
      setCid(created.id);
      setView("thread");
    },
  });

  // Guard del prefill: si aparece un `pendingPrefill` sin `cid` seleccionado,
  // el `ThreadInput` no está montado y el prefill quedaría huérfano. Creamos
  // una conversación nueva y pivotamos a thread — así el prefill del pipeline
  // no cae en la conv anterior.
  useEffect(() => {
    if (!pendingPrefill) return;
    if (cid != null) return;
    if (prefillNewConvMutation.isPending) return;
    prefillNewConvMutation.mutate();
  }, [pendingPrefill, cid, prefillNewConvMutation]);

  // ESC context-aware: dentro de un thread vuelve al listado; en el listado
  // cierra el panel entero. Fase bubble + `!e.defaultPrevented` para respetar
  // handlers internos (popovers/autocompletes del thread) que ya consumieron
  // la tecla antes de que llegue acá.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (view === "thread") {
        setView("list");
      } else {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view, onClose]);

  return (
    <div className="h-full flex flex-col bg-content1">
      <div className="flex items-center justify-between gap-2 border-b border-divider px-3 py-2">
        <div className="flex items-center gap-1 min-w-0">
          {view === "thread" && (
            <AppTooltip variant="action" title="Volver al listado" placement="bottom">
              <Button
                isIconOnly
                size="sm"
                variant="light"
                onPress={() => setView("list")}
                aria-label="Volver al listado de conversaciones"
              >
                <ChevronLeft size={16} />
              </Button>
            </AppTooltip>
          )}
          <span className="text-base font-semibold truncate">
            {view === "list" ? "Conversaciones" : "Chat IA"}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <AppTooltip variant="action" title="Abrir pantalla completa" placement="bottom">
            <Link
              to={cid != null ? `/chat?cid=${cid}` : "/chat"}
              onClick={onClose}
              className="inline-flex items-center justify-center rounded-md p-1.5 hover:bg-default-100 text-default-600"
              aria-label="Abrir pantalla completa"
            >
              <ExternalLink size={14} />
            </Link>
          </AppTooltip>
          <AppTooltip variant="action" title="Cerrar" placement="bottom">
            <Button
              isIconOnly
              size="sm"
              variant="light"
              onPress={onClose}
              aria-label="Cerrar chat"
            >
              <X size={16} />
            </Button>
          </AppTooltip>
        </div>
      </div>
      {activeJobContext && view === "thread" && (
        <ChatJobContextCard
          context={activeJobContext}
          onDismiss={clearJobContext}
        />
      )}
      <div className="flex-1 min-h-0 overflow-hidden">
        {view === "list" ? (
          <div className="p-3 h-full">
            <ConversationsList
              activeCid={cid}
              onSelect={(next) => {
                setCid(next);
                setView("thread");
              }}
              includeObfuscated={includeObfuscated}
              onChangeIncludeObfuscated={setIncludeObfuscated}
            />
          </div>
        ) : (
          <ConversationThread cid={cid} onConversationCreated={setCid} />
        )}
      </div>
    </div>
  );
}
