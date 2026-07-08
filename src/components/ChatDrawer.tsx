import {
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerHeader,
} from "@heroui/drawer";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getListarConversaciones } from "../api/chatClient";
import { ConversationsList } from "../pages/Chat/ConversationsList";
import { ConversationThread } from "../pages/Chat/ConversationThread";

export interface ChatDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

/** Drawer lateral con el thread de la conversación activa. Al abrir, si no
 *  hay cid local, arranca en la última activa del backend. El picker de
 *  conversaciones se accede tocando "Ver todas" → ruta /chat. El drawer NO
 *  comparte estado con la página (regla 2: sin Context); su cid local se
 *  reinicia si el dev cierra y reabre. */
export function ChatDrawer({ isOpen, onClose }: ChatDrawerProps) {
  const [cid, setCid] = useState<number | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [includeObfuscated, setIncludeObfuscated] = useState(true);

  // Sólo dispara cuando el drawer está abierto y no hay cid resuelto. Trae
  // la última activa (ordenada active → desc en el backend).
  const latestActiveQuery = useQuery({
    queryKey: [
      "getListarConversaciones",
      { includeObfuscated: false, limit: 1, hint: "drawer-latest" },
    ],
    queryFn: () =>
      getListarConversaciones({ include_obfuscated: false, limit: 1 }),
    enabled: isOpen && cid == null,
  });

  useEffect(() => {
    if (!isOpen || cid != null) return;
    if (!latestActiveQuery.isSuccess) return;
    const items = latestActiveQuery.data.items ?? [];
    if (items.length > 0) {
      setCid(items[0].id);
    } else {
      // Sin conversaciones activas: el thread placeholder pide "creá una
      // nueva" — para que el botón sea accesible, abrimos el picker.
      setShowPicker(true);
    }
  }, [isOpen, cid, latestActiveQuery.isSuccess, latestActiveQuery.data]);

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      placement="right"
      size="md"
      backdrop="blur"
    >
      <DrawerContent>
        <DrawerHeader className="flex items-center justify-between gap-2 border-b border-divider">
          <span className="text-base font-semibold">Chat IA</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPicker((v) => !v)}
              className="text-xs text-primary hover:underline"
            >
              {showPicker ? "Ocultar listado" : "Cambiar conversación"}
            </button>
            <Link
              to={cid != null ? `/chat?cid=${cid}` : "/chat"}
              onClick={onClose}
              className="text-xs text-primary hover:underline"
            >
              Abrir pantalla completa
            </Link>
          </div>
        </DrawerHeader>
        <DrawerBody className="p-0">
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
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  );
}
