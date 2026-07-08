import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { RefreshCw } from "lucide-react";
import type { ChatWsState } from "./types";

export interface ChatConnectionChipProps {
  state: ChatWsState;
  /** Callback del reintento manual — normalmente `() => chatWs.connect(...)`
   *  con el provider de token del consumidor. */
  onReconnect: () => void;
}

/** Chip de estado de la conexión WS del chat + botón de reconexión manual.
 *  Componente agnóstico al contenedor (regla 18): el consumidor decide dónde
 *  vive (típicamente arriba del scroll area del thread). */
export function ChatConnectionChip({
  state,
  onReconnect,
}: ChatConnectionChipProps) {
  if (state.status === "idle") return null;

  const view = viewFor(state);
  if (!view) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 px-4 py-2 border-b border-divider bg-content1 flex-shrink-0">
      <Chip size="sm" variant="flat" color={view.color}>
        {view.label}
      </Chip>
      {view.showReconnect && (
        <Button
          size="sm"
          variant="light"
          startContent={<RefreshCw size={14} />}
          onPress={onReconnect}
        >
          {view.reconnectLabel}
        </Button>
      )}
    </div>
  );
}

type ChipView = {
  color: "default" | "primary" | "secondary" | "success" | "warning" | "danger";
  label: string;
  showReconnect: boolean;
  reconnectLabel: string;
};

function viewFor(state: ChatWsState): ChipView | null {
  switch (state.status) {
    case "connecting":
      return {
        color: "warning",
        label: "Conectando al supervisor…",
        showReconnect: false,
        reconnectLabel: "Reconectar",
      };
    case "ready":
      return {
        color: "success",
        label: "Conectado",
        showReconnect: false,
        reconnectLabel: "Reconectar",
      };
    case "reconnecting":
      return {
        color: "warning",
        label:
          state.reconnectInSec != null
            ? `Reconectando en ${state.reconnectInSec}s (intento #${state.attempt})`
            : `Reconectando (intento #${state.attempt})`,
        showReconnect: true,
        reconnectLabel: "Reconectar ahora",
      };
    case "disconnected":
      return {
        color: "default",
        label: "Sin conexión con el supervisor",
        showReconnect: true,
        reconnectLabel: "Reconectar",
      };
    case "auth_failed":
      return {
        color: "danger",
        label: "Sesión vencida — reintentá para reautenticar",
        showReconnect: true,
        reconnectLabel: "Reintentar",
      };
    case "limit_reached":
      return {
        color: "danger",
        label: "Cap de tokens alcanzado en esta conversación",
        showReconnect: false,
        reconnectLabel: "Reconectar",
      };
    default:
      return null;
  }
}
