// Singleton module-level del cliente WS del chat IA.
//
// Contrato canónico: ViewContainerDoc `mcp::management_http::chat`, sección
// "Protocolo WS `/ws/chat`". Auth por primer frame (los browsers no pueden
// setear headers en el handshake WS), una sesión por dev_id server-side con
// keepalive TTL 60s, y streaming del assistant por chunks `assistant`
// consolidados en `result`.
//
// Este módulo NO depende de React — los consumidores leen el estado con
// `useSyncExternalStore` (built-in). Existe una sola conexión WS por dev
// aunque haya varios componentes montados (página `/chat` + drawer global):
// el server mismo modela "una sesión por dev_id, varias conexiones WS
// attach/detach a la misma sesión" y el singleton materializa ese modelo
// del lado cliente evitando conexiones ruidosas.

import { CHAT_WS_URL } from "../lib/config";
import type {
  ChatWsState,
  WsFrameDown,
  WsFrameUp,
} from "../pages/Chat/types";

// ---- Backoff / keepalive ------------------------------------------------

const RECONNECT_STEPS_MS = [1000, 2000, 4000, 8000, 16000, 30000] as const;
const KEEPALIVE_INTERVAL_MS = 25_000;

/** Paso de backoff para el intento N (cap en el último step). */
function backoffFor(attempt: number): number {
  const idx = Math.min(attempt, RECONNECT_STEPS_MS.length - 1);
  return RECONNECT_STEPS_MS[idx];
}

// ---- Estado inicial ------------------------------------------------------

const INITIAL_STATE: ChatWsState = Object.freeze({
  status: "idle",
  conversationId: null,
  model: null,
  tier: null,
  reconnectInSec: null,
  attempt: 0,
  turn: Object.freeze({
    userText: null,
    assistantChunks: [],
    toolCalls: [],
    startedAt: null,
    status: "idle",
    error: null,
    tokensUsed: null,
    tokenCap: null,
  }),
  lastCompletedAt: null,
}) as ChatWsState;

// ---- Singleton -----------------------------------------------------------

let state: ChatWsState = INITIAL_STATE;
const listeners = new Set<() => void>();

let ws: WebSocket | null = null;
let tokenProvider: (() => string | null) | null = null;

let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectCountdownTimer: ReturnType<typeof setInterval> | null = null;
let keepaliveTimer: ReturnType<typeof setInterval> | null = null;

function setState(next: ChatWsState): void {
  state = Object.freeze(next);
  for (const l of listeners) l();
}

function patchState(patch: Partial<ChatWsState>): void {
  setState({ ...state, ...patch });
}

function patchTurn(patch: Partial<ChatWsState["turn"]>): void {
  setState({ ...state, turn: { ...state.turn, ...patch } });
}

// ---- Timers helpers ------------------------------------------------------

function clearKeepalive(): void {
  if (keepaliveTimer) {
    clearInterval(keepaliveTimer);
    keepaliveTimer = null;
  }
}

function startKeepalive(): void {
  clearKeepalive();
  keepaliveTimer = setInterval(() => {
    sendFrame({ type: "keepalive" });
  }, KEEPALIVE_INTERVAL_MS);
}

function clearReconnectTimers(): void {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (reconnectCountdownTimer) {
    clearInterval(reconnectCountdownTimer);
    reconnectCountdownTimer = null;
  }
}

// ---- Transporte ----------------------------------------------------------

function sendFrame(frame: WsFrameUp): boolean {
  if (!ws || ws.readyState !== WebSocket.OPEN) return false;
  try {
    ws.send(JSON.stringify(frame));
    return true;
  } catch {
    return false;
  }
}

function scheduleReconnect(): void {
  clearReconnectTimers();
  if (!tokenProvider) return;

  const attempt = state.attempt;
  const delayMs = backoffFor(attempt);
  const delaySec = Math.round(delayMs / 1000);

  patchState({
    status: "reconnecting",
    reconnectInSec: delaySec,
    attempt: attempt + 1,
  });

  // Countdown 1s para el chip.
  reconnectCountdownTimer = setInterval(() => {
    const cur = state.reconnectInSec;
    if (cur == null || cur <= 1) {
      if (reconnectCountdownTimer) {
        clearInterval(reconnectCountdownTimer);
        reconnectCountdownTimer = null;
      }
      return;
    }
    patchState({ reconnectInSec: cur - 1 });
  }, 1000);

  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    openSocket();
  }, delayMs);
}

function openSocket(): void {
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
    return;
  }
  if (!tokenProvider) return;
  if (!CHAT_WS_URL) {
    patchState({ status: "disconnected" });
    return;
  }

  patchState({
    status: "connecting",
    reconnectInSec: null,
  });

  let sock: WebSocket;
  try {
    sock = new WebSocket(CHAT_WS_URL);
  } catch (err) {
    console.warn("[chatWs] constructor failed", err);
    scheduleReconnect();
    return;
  }
  ws = sock;

  sock.addEventListener("open", () => {
    const token = tokenProvider?.() ?? null;
    if (!token) {
      // Sin token no tiene sentido continuar — cerramos y marcamos
      // auth_failed para no loopear.
      patchState({ status: "auth_failed" });
      try {
        sock.close();
      } catch {
        /* ignore */
      }
      return;
    }
    sendFrame({ type: "auth", token });
  });

  sock.addEventListener("message", (ev) => {
    handleMessage(ev.data);
  });

  sock.addEventListener("close", (ev) => {
    clearKeepalive();
    ws = null;
    // 1008 = policy_violation → uso convencional del server para "auth
    // required / auth failed". Si el server manda `error auth_required`
    // antes de cerrar, el patch a auth_failed ya se aplicó en handleMessage.
    const authFailure =
      ev.code === 1008 ||
      /auth/i.test(ev.reason ?? "") ||
      state.status === "auth_failed";
    if (authFailure) {
      patchState({ status: "auth_failed", reconnectInSec: null });
      return;
    }
    scheduleReconnect();
  });

  sock.addEventListener("error", () => {
    // El close event se dispara igual después; no forzamos reconnect acá
    // para no duplicar el schedule.
  });
}

// ---- Message dispatch ----------------------------------------------------

function handleMessage(raw: unknown): void {
  if (typeof raw !== "string") return;
  let frame: unknown;
  try {
    frame = JSON.parse(raw);
  } catch {
    console.warn("[chatWs] frame no-JSON ignorado", raw);
    return;
  }
  if (!frame || typeof frame !== "object" || !("type" in frame)) {
    console.warn("[chatWs] frame sin type ignorado", frame);
    return;
  }

  const f = frame as WsFrameDown;
  switch (f.type) {
    case "ready": {
      patchState({
        status: "ready",
        conversationId: f.conversation_id,
        model: f.model,
        tier: f.tier,
        attempt: 0,
        reconnectInSec: null,
      });
      startKeepalive();
      return;
    }
    case "assistant": {
      const chunk = String(f.text ?? "");
      if (!chunk) return;
      patchTurn({
        assistantChunks: [...state.turn.assistantChunks, chunk],
        status: "streaming",
      });
      return;
    }
    case "tool_use": {
      const id =
        typeof (f as Record<string, unknown>).id === "string"
          ? ((f as Record<string, unknown>).id as string)
          : `tool-${Date.now()}-${state.turn.toolCalls.length}`;
      const rawLabel =
        (f as Record<string, unknown>).name ??
        (f as Record<string, unknown>).tool_name ??
        (f as Record<string, unknown>).label;
      const label = typeof rawLabel === "string" ? rawLabel : "tool call";
      patchTurn({
        toolCalls: [...state.turn.toolCalls, { id, label }],
        status: state.turn.status === "idle" ? "streaming" : state.turn.status,
      });
      return;
    }
    case "result": {
      patchState({
        turn: {
          userText: null,
          assistantChunks: [],
          toolCalls: [],
          startedAt: null,
          status: "idle",
          error: null,
          tokensUsed: f.tokens_used,
          tokenCap: f.token_cap,
        },
        lastCompletedAt: new Date().toISOString(),
      });
      return;
    }
    case "error": {
      const msg =
        typeof (f as { message?: unknown }).message === "string"
          ? ((f as { message?: string }).message as string)
          : "Error en el turno";
      // Contrato: si el error es `auth_required`, el server cierra el WS
      // enseguida. Marcamos auth_failed acá para que el `close` no
      // reintente en loop.
      if (/auth/i.test(msg)) {
        patchState({ status: "auth_failed" });
        return;
      }
      patchTurn({ status: "errored", error: msg });
      return;
    }
    case "limit_reached": {
      patchState({
        status: "limit_reached",
        turn: {
          ...state.turn,
          status: "idle",
          tokensUsed: f.tokens_used,
          tokenCap: f.token_cap,
        },
      });
      clearKeepalive();
      return;
    }
    default: {
      console.warn("[chatWs] frame type desconocido ignorado", f);
      return;
    }
  }
}

// ---- API pública ---------------------------------------------------------

export const chatWs = {
  getState(): ChatWsState {
    return state;
  },

  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  /** Abre la conexión si no está abierta. Idempotente. Guarda el provider
   *  del token para que el `open` de futuras reconexiones lo re-lea (el
   *  JWT puede haber cambiado por refresh). Desde `auth_failed` o
   *  `limit_reached` (después de crear nueva conv), forzamos re-handshake
   *  cerrando el socket vivo (si lo hay) — el próximo `ready` traerá el
   *  `conversation_id` actualizado. */
  connect(getToken: () => string | null): void {
    tokenProvider = getToken;
    const forceReopen =
      state.status === "auth_failed" || state.status === "limit_reached";
    if (forceReopen) {
      if (ws) {
        try {
          ws.close(1000, "manual-reopen");
        } catch {
          /* ignore */
        }
        ws = null;
      }
      setState({
        ...INITIAL_STATE,
        turn: { ...INITIAL_STATE.turn },
      });
    }
    clearReconnectTimers();
    openSocket();
  },

  /** Cierra la conexión manualmente. No suele usarse (mantenemos la sesión
   *  viva entre rutas), pero se expone para el logout. */
  disconnect(): void {
    clearReconnectTimers();
    clearKeepalive();
    tokenProvider = null;
    if (ws) {
      try {
        ws.close(1000, "manual");
      } catch {
        /* ignore */
      }
      ws = null;
    }
    setState({
      ...INITIAL_STATE,
      turn: { ...INITIAL_STATE.turn },
    });
  },

  /** Envía un turno del user. No-op si el WS no está `ready` o si ya hay
   *  un turno en curso (no cancel_turn en v1). Devuelve `true` si el frame
   *  se envió por el socket. */
  sendUser(text: string): boolean {
    const trimmed = text.trim();
    if (!trimmed) return false;
    if (state.status !== "ready") return false;
    if (state.turn.status !== "idle") return false;

    patchState({
      turn: {
        userText: trimmed,
        assistantChunks: [],
        toolCalls: [],
        startedAt: new Date().toISOString(),
        status: "sending",
        error: null,
        tokensUsed: state.turn.tokensUsed,
        tokenCap: state.turn.tokenCap,
      },
    });
    const ok = sendFrame({ type: "user", text: trimmed });
    if (!ok) {
      patchTurn({ status: "errored", error: "No se pudo enviar el mensaje" });
      return false;
    }
    return true;
  },
};
