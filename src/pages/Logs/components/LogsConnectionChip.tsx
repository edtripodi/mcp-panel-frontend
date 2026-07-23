import type { LogsWsState } from "../types/logsWs";

export interface LogsConnectionChipProps {
  state: LogsWsState;
  /** Reintento manual — típicamente `logsWs.connect(getAccessToken)`. */
  onReconnect: () => void;
}

/** Color del punto por estado. Tokens, no hex. */
const DOT: Record<ChipView["color"], string> = {
  default: "bg-default-400",
  primary: "bg-primary",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
};

const TEXT: Record<ChipView["color"], string> = {
  default: "text-default-500",
  primary: "text-primary",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
};

/** Estado de la conexión al bus de eventos + reintento manual.
 *
 *  Vive dentro de la status line del terminal, que mide 20px: por eso es un
 *  punto de color + texto y no un `<Chip>` de HeroUI (que mide 24 y en una
 *  franja de 20 se ve reventado). El estado sigue leyéndose de un vistazo
 *  por el color, que es para lo que estaba el chip. */
export function LogsConnectionChip({
  state, onReconnect,
}: LogsConnectionChipProps) {
  const view = viewFor(state);
  if (!view) return null;

  return (
    <span className="flex items-center gap-1.5 min-w-0">
      <span
        aria-hidden
        className={`shrink-0 h-1.5 w-1.5 rounded-full ${DOT[view.color]}`}
      />
      <span className={`truncate ${TEXT[view.color]}`}>{view.label}</span>
      {view.showReconnect && (
        <button
          type="button"
          onClick={onReconnect}
          className="shrink-0 text-primary uppercase rounded outline-none focus-visible:ring-2 focus-visible:ring-primary hover:underline"
        >
          {view.reconnectLabel}
        </button>
      )}
    </span>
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
