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

/** Datos del job de pipeline al que el usuario está contestando. Se muestran
 *  como card en el header del panel del chat mientras la sesión "responder
 *  a un job" siga viva — hasta que el user cierre el chat o descarte la card. */
export interface JobContextCard {
  kind: "design" | "feature";
  jobId: number;
  planId: number;
  planTitle?: string | null;
  serviceSlug?: string | null;
  status?: string | null;
  rounds?: number | null;
  requestedAt?: string | null;
  finishedAt?: string | null;
  /** Snippet corto para preview — típicamente los primeros N caracteres de
   *  `questions_md`. Se recorta para que la card no crezca. */
  descriptionSnippet?: string | null;
}

export interface ChatPrefillContextValue {
  isChatOpen: boolean;
  setChatOpen: (v: boolean) => void;
  toggleChat: () => void;
  pendingPrefill: ChatPrefill | null;
  activeJobContext: JobContextCard | null;
  /** Abre el panel de chat lateral, deja un prefill listo para el próximo
   *  render del `ThreadInput` y (opcional) fija una card de contexto del job
   *  al que se está respondiendo. Reemplaza el texto y el contexto previos —
   *  la acción es explícita del usuario. */
  openChatWithPrefill: (text: string, context?: JobContextCard) => void;
  consumePrefill: () => void;
  clearJobContext: () => void;
}

const ChatPrefillContext = createContext<ChatPrefillContextValue | null>(null);

/** Provider global para el estado del panel de chat lateral + un prefill
 *  one-shot para el input del thread + una card de contexto del job. Reemplaza
 *  al `useState` local que vivía en `Layout` así páginas anidadas
 *  (ej. `DesignJobDetail`) pueden abrir el chat con contexto pre-cargado. */
export function ChatPrefillProvider({ children }: { children: ReactNode }) {
  const [isChatOpen, setChatOpen] = useState(false);
  const [pendingPrefill, setPendingPrefill] = useState<ChatPrefill | null>(null);
  const [activeJobContext, setActiveJobContext] = useState<JobContextCard | null>(null);

  const toggleChat = useCallback(() => setChatOpen((v) => !v), []);

  const openChatWithPrefill = useCallback(
    (text: string, context?: JobContextCard) => {
      setPendingPrefill({ text });
      setActiveJobContext(context ?? null);
      setChatOpen(true);
    },
    [],
  );

  const consumePrefill = useCallback(() => setPendingPrefill(null), []);
  const clearJobContext = useCallback(() => setActiveJobContext(null), []);

  const value = useMemo<ChatPrefillContextValue>(
    () => ({
      isChatOpen,
      setChatOpen,
      toggleChat,
      pendingPrefill,
      activeJobContext,
      openChatWithPrefill,
      consumePrefill,
      clearJobContext,
    }),
    [
      isChatOpen,
      toggleChat,
      pendingPrefill,
      activeJobContext,
      openChatWithPrefill,
      consumePrefill,
      clearJobContext,
    ],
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
