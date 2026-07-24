import { Button } from "@heroui/button";
import { MessageSquare } from "lucide-react";
import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { AppTooltip } from "./ChartTooltipCard";

const SHORTCUT_HINT =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform)
    ? "⌘I"
    : "Ctrl+I";

export interface ChatLauncherProps {
  isOpen: boolean;
  onToggle: () => void;
}

/** FAB inferior-derecho que togglea el panel de chat dockeado en el body.
 *  Es controlado — el estado vive en `Layout`. También responde al atajo
 *  `Cmd/Ctrl+I` desde cualquier ruta autenticada.
 *
 *  En la ruta `/chat` (pantalla completa) tanto el FAB como el atajo se
 *  desactivan. Cuando el panel está abierto el FAB también se oculta —
 *  el header del panel provee su propio botón de cierre. */
export function ChatLauncher({ isOpen, onToggle }: ChatLauncherProps) {
  const location = useLocation();
  const isOnChatRoute = location.pathname.startsWith("/chat");

  useEffect(() => {
    if (isOnChatRoute) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === "i" || e.key === "I")) {
        e.preventDefault();
        e.stopPropagation();
        onToggle();
      }
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () =>
      window.removeEventListener("keydown", onKey, { capture: true });
  }, [isOnChatRoute, onToggle]);

  if (isOnChatRoute || isOpen) return null;

  return (
    <AppTooltip
      variant="action"
      title={`Chat IA (${SHORTCUT_HINT})`}
      placement="left"
    >
      <Button
        isIconOnly
        size="lg"
        color="primary"
        radius="full"
        onPress={onToggle}
        aria-label="Abrir chat IA"
        className="fixed bottom-4 right-4 z-40 h-[2.55rem] w-[2.55rem] min-w-[2.55rem] shadow-lg"
      >
        <MessageSquare size={17} />
      </Button>
    </AppTooltip>
  );
}
