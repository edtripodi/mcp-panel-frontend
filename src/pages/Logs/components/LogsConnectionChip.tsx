import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { RefreshCw } from "lucide-react";
import type { LogsWsState } from "../types/logsWs";

export interface LogsConnectionChipProps {
  state: LogsWsState;
  /** Reintento manual — típicamente `logsWs.connect(getAccessToken)`. */
  onReconnect: () => void;
}

/** Estado de la conexión al bus de eventos + reintento manual. Agnóstico al
 *  contenedor: el consumidor decide dónde vive. */
export function LogsConnectionChip({
  state, onReconnect,
}: LogsConnectionChipProps) {
  const view = viewFor(state);
  if (!view) return null;

  return (
    <div className="flex items-center gap-1.5 min-w-0">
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
  color: "default" | "primary" | "success" | "warning" | "danger";
  label: string;
  showReconnect: boolean;
  reconnectLabel: string;
};

function viewFor(state: LogsWsState): ChipView | null {
  switch (state.status) {
    case "idle":
    case "disconnected":
      return null;
    case "connecting":
      return {
        color: "warning",
        label: "Conectando al bus…",
        showReconnect: false,
        reconnectLabel: "Reconectar",
      };
    case "authenticating":
      return {
        color: "warning",
        label: "Autenticando…",
        showReconnect: false,
        reconnectLabel: "Reconectar",
      };
    case "subscribing":
      return {
        color: "warning",
        label: "Suscribiendo…",
        showReconnect: false,
        reconnectLabel: "Reconectar",
      };
    case "live":
      return {
        color: "success",
        label:
          state.topics.length > 0
            ? `En vivo · ${state.topics.length} ${state.topics.length === 1 ? "fuente" : "fuentes"}`
            : "En vivo",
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
    case "unavailable":
      return {
        color: "default",
        label: "Sólo histórico — el tail en vivo no está disponible en este entorno",
        showReconnect: true,
        reconnectLabel: "Reintentar",
      };
    case "auth_failed":
      return {
        color: "danger",
        label: "Sesión vencida — reintentá para reautenticar",
        showReconnect: true,
        reconnectLabel: "Reintentar",
      };
    case "forbidden":
      return {
        color: "danger",
        label: "Tu cuenta está deshabilitada para el bus de eventos",
        showReconnect: false,
        reconnectLabel: "Reintentar",
      };
    case "protocol_error":
      return {
        color: "danger",
        label: "El server rechazó un frame del cliente",
        showReconnect: true,
        reconnectLabel: "Reintentar",
      };
    default:
      return null;
  }
}
