import { Button } from "@heroui/button";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ExternalLink, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getListarConversaciones } from "../api/chatClient";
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
 *  la vista por default es `"thread"` (auto-resuelve la última conversación
 *  activa del backend); el user vuelve al listado con el back arrow del header
 *  y desde ahí elige otra conversación. Si el auto-resolve no encuentra
 *  ninguna activa, arranca en `"list"` para que el user cree una. No comparte
 *  estado con la página `/chat` — su `cid` es local al panel. */
export function ChatSidePanel({ onClose }: ChatSidePanelProps) {
  const [cid, setCid] = useState<number | null>(null);
  const [view, setView] = useState<PanelView>("thread");
  const [includeObfuscated, setIncludeObfuscated] = useState(true);
  const { activeJobContext, clearJobContext, pendingPrefill } = useChatPrefill();

  const latestActiveQuery = useQuery({
    queryKey: [
      "getListarConversaciones",
      { includeObfuscated: false, limit: 1, hint: "sidepanel-latest" },
    ],
    queryFn: () =>
      getListarConversaciones({ include_obfuscated: false, limit: 1 }),
    enabled: cid == null,
  });

  useEffect(() => {
    if (cid != null) return;
    if (!latestActiveQuery.isSuccess) return;
    const items = latestActiveQuery.data.items ?? [];
    if (items.length > 0) {
      setCid(items[0].id);
    } else {
      setView("list");
    }
  }, [cid, latestActiveQuery.isSuccess, latestActiveQuery.data]);

  // Guard del prefill: si aparece un `pendingPrefill` estando en list view,
  // el `ThreadInput` no está montado y el prefill quedaría huérfano (nunca
  // se inyecta). Forzamos el pivot a thread — el auto-resolve del `cid` o
  // el que ya haya elegido el user resuelve la conversación destino.
  useEffect(() => {
    if (pendingPrefill && view === "list") {
      setView("thread");
    }
  }, [pendingPrefill, view]);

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
