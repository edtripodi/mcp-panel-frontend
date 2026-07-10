import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export interface ChatPrefill {
  /** Texto que se copia una sola vez al `useState` local del `ThreadInput`
   *  cuando aparece en el context. El consumidor llama `consumePrefill()` en
   *  el mismo `useEffect` que lo lee, así el prefill queda usado y no se
   *  re-inyecta al remount del panel. */
  text: string;
}

export interface ChatPrefillContextValue {
  isChatOpen: boolean;
  setChatOpen: (v: boolean) => void;
  toggleChat: () => void;
  pendingPrefill: ChatPrefill | null;
  /** Abre el panel de chat lateral y deja un prefill listo para el próximo
   *  render del `ThreadInput`. Reemplaza cualquier texto en curso — la acción
   *  es explícita del usuario (ej. "Contestar preguntas"). */
  openChatWithPrefill: (text: string) => void;
  consumePrefill: () => void;
}

const ChatPrefillContext = createContext<ChatPrefillContextValue | null>(null);

/** Provider global para el estado del panel de chat lateral + un prefill
 *  one-shot para el input del thread. Reemplaza al `useState` local que vivía
 *  en `Layout` así páginas anidadas (ej. `DesignJobDetail`) pueden abrir el
 *  chat con contexto pre-cargado. */
export function ChatPrefillProvider({ children }: { children: ReactNode }) {
  const [isChatOpen, setChatOpen] = useState(false);
  const [pendingPrefill, setPendingPrefill] = useState<ChatPrefill | null>(null);

  const toggleChat = useCallback(() => setChatOpen((v) => !v), []);

  const openChatWithPrefill = useCallback((text: string) => {
    setPendingPrefill({ text });
    setChatOpen(true);
  }, []);

  const consumePrefill = useCallback(() => setPendingPrefill(null), []);

  const value = useMemo<ChatPrefillContextValue>(
    () => ({
      isChatOpen,
      setChatOpen,
      toggleChat,
      pendingPrefill,
      openChatWithPrefill,
      consumePrefill,
    }),
    [isChatOpen, toggleChat, pendingPrefill, openChatWithPrefill, consumePrefill],
  );

  return (
    <ChatPrefillContext.Provider value={value}>
      {children}
    </ChatPrefillContext.Provider>
  );
}

export function useChatPrefill(): ChatPrefillContextValue {
  const ctx = useContext(ChatPrefillContext);
  if (!ctx) {
    throw new Error(
      "useChatPrefill debe usarse dentro de <ChatPrefillProvider>",
    );
  }
  return ctx;
}
