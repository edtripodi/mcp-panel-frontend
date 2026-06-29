import { Button } from "@heroui/button";
import { Tooltip } from "@heroui/tooltip";
import { MessageSquare } from "lucide-react";
import { useEffect, useState } from "react";
import { ChatDrawer } from "./ChatDrawer";

const SHORTCUT_HINT =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform)
    ? "⌘I"
    : "Ctrl+I";

/** FAB inferior-derecho que abre el `ChatDrawer` global. También responde al
 *  atajo `Cmd/Ctrl+I` desde cualquier ruta. El listener vive a nivel
 *  componente — montado mientras el panel está autenticado (Layout). */
export function ChatLauncher() {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === "i" || e.key === "I")) {
        e.preventDefault();
        e.stopPropagation();
        setIsOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () =>
      window.removeEventListener("keydown", onKey, { capture: true });
  }, []);

  return (
    <>
      <Tooltip content={`Chat IA (${SHORTCUT_HINT})`} placement="left">
        <Button
          isIconOnly
          size="lg"
          color="primary"
          radius="full"
          onPress={() => setIsOpen(true)}
          aria-label="Abrir chat IA"
          className="fixed bottom-4 right-4 z-40 shadow-lg"
        >
          <MessageSquare size={20} />
        </Button>
      </Tooltip>
      <ChatDrawer isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </>
  );
}
