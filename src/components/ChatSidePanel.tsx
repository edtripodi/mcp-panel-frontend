import { Button } from "@heroui/button";
import { Tooltip } from "@heroui/tooltip";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getListarConversaciones } from "../api/chatClient";
import { useChatPrefill } from "../contexts/ChatPrefillContext";
import { ChatJobContextCard } from "../pages/Chat/ChatJobContextCard";
import { ConversationsList } from "../pages/Chat/ConversationsList";
import { ConversationThread } from "../pages/Chat/ConversationThread";

export interface ChatSidePanelProps {
  onClose: () => void;
}

/** Panel dockeado a la derecha del body, coexistiendo con el contenido de la
 *  página (no es un Drawer con backdrop). Mismo comportamiento del ex-`ChatDrawer`:
 *  al montarse, si no hay `cid` local resuelve la última conversación activa
 *  del backend; el picker es opt-in vía "Cambiar conversación". No comparte
 *  estado con la página `/chat` — su `cid` es local al panel. */
export function ChatSidePanel({ onClose }: ChatSidePanelProps) {
  const [cid, setCid] = useState<number | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [includeObfuscated, setIncludeObfuscated] = useState(true);
  const { activeJobContext, clearJobContext } = useChatPrefill();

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
      setShowPicker(true);
    }
  }, [cid, latestActiveQuery.isSuccess, latestActiveQuery.data]);

  return (
    <div className="h-full flex flex-col bg-content1">
      <div className="flex items-center justify-between gap-2 border-b border-divider px-3 py-2">
        <span className="text-base font-semibold">Chat IA</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowPicker((v) => !v)}
            className="text-xs text-primary hover:underline px-2"
          >
            {showPicker ? "Ocultar listado" : "Cambiar conversación"}
          </button>
          <Tooltip content="Abrir pantalla completa" placement="bottom">
            <Link
              to={cid != null ? `/chat?cid=${cid}` : "/chat"}
              onClick={onClose}
              className="inline-flex items-center justify-center rounded-md p-1.5 hover:bg-default-100 text-default-600"
              aria-label="Abrir pantalla completa"
            >
              <ExternalLink size={14} />
            </Link>
          </Tooltip>
          <Tooltip content="Cerrar" placement="bottom">
            <Button
              isIconOnly
              size="sm"
              variant="light"
              onPress={onClose}
              aria-label="Cerrar chat"
            >
              <X size={16} />
            </Button>
          </Tooltip>
        </div>
      </div>
      {activeJobContext && !showPicker && (
        <ChatJobContextCard
          context={activeJobContext}
          onDismiss={clearJobContext}
        />
      )}
      <div className="flex-1 min-h-0 overflow-hidden">
        {showPicker ? (
          <div className="p-3 h-full">
            <ConversationsList
              activeCid={cid}
              onSelect={(next) => {
                setCid(next);
                setShowPicker(false);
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
