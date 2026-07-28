// Singleton module-level del cliente WS del bus de eventos del MCP (`/ws`).
//
// Contrato canónico: EndpointDoc `mcp GET /ws`. Auth por primer frame con
// timeout de 10s, suscripción por topic con glob, techo de 50 topics por
// conexión, y `subscribed` como set completo vigente (no delta).
//
// Este módulo NO depende de React ni de HeroUI — los consumidores leen el
// estado con `useSyncExternalStore`. Las LÍNEAS no viven en ese estado: a
// ~27 ev/s medidos, un `setState` por línea repinta la consola entera. Por
// eso hay dos canales: `subscribe()` para cambios de estado (raros) y
// `onEvent()` para el chorro de datos, que el consumidor acumula en un ref y
// vuelca cada 250ms.

import { MCP_WS_URL } from "../lib/config";
import { openMockWebSocket } from "../mocks/ws";
import { toLogLineVM } from "../pages/Logs/types/logLine";
import type { LogLineVM } from "../pages/Logs/types/logLine";
import type {
  LogsLagMark,
  LogsWsFrameDown,
  LogsWsFrameUp,
  LogsWsState,
} from "../pages/Logs/types/logsWs";
import type { LogLine } from "./types";

const RECONNECT_STEPS_MS = [1000, 2000, 4000, 8000, 16000, 30000] as const;
const KEEPALIVE_INTERVAL_MS = 25_000;
/** El server corta a los 10s si no llegó el frame de auth. El cliente vigila
 *  lo mismo del otro lado: si no hay `ready`, el socket quedó colgado. */
const AUTH_TIMEOUT_MS = 10_000;
/** Intentos fallidos sin haber llegado nunca a `ready` antes de declarar el
 *  bus `unavailable` y dejar de reintentar. */
const UNAVAILABLE_AFTER_ATTEMPTS = 2;

/** Evento entregado a los consumidores de `onEvent`. */
export type LogsWsPayload =
  | { kind: "line"; line: LogLineVM }
  | { kind: "lag"; mark: LogsLagMark };

function backoffFor(attempt: number): number {
  const idx = Math.min(attempt, RECONNECT_STEPS_MS.length - 1);
  return RECONNECT_STEPS_MS[idx];
}

const INITIAL_STATE: LogsWsState = Object.freeze({
  status: "idle",
  topics: [],
  lastLagAt: null,
  attempt: 0,
  reconnectInSec: null,
}) as LogsWsState;

let state: LogsWsState = INITIAL_STATE;
const listeners = new Set<() => void>();
const eventListeners = new Set<(payload: LogsWsPayload) => void>();

let ws: WebSocket | null = null;
let tokenProvider: (() => string | null) | null = null;
/** Topics que el consumidor quiere. El `state.topics` es lo que el server
 *  confirmó — pueden diferir mientras viaja el `subscribe`. */
let desiredTopics: string[] = [];
/** ¿Esta conexión llegó alguna vez a `ready`? Distingue "el bus no está
 *  publicado" (el host devuelve 404 en `/ws`) de una caída transitoria. */
let everReady = false;
/** Marca un cierre deliberado (unmount / toggle live off) para que el
 *  handler de `close` no programe una reconexión. */
let intentionalClose = false;
let lagSeq = 0;

let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectCountdownTimer: ReturnType<typeof setInterval> | null = null;
let keepaliveTimer: ReturnType<typeof setInterval> | null = null;
let authTimer: ReturnType<typeof setTimeout> | null = null;

function setState(next: LogsWsState): void {
  state = Object.freeze(next);
  for (const l of listeners) l();
}

function patchState(patch: Partial<LogsWsState>): void {
  setState({ ...state, ...patch });
}

function emit(payload: LogsWsPayload): void {
  for (const cb of eventListeners) cb(payload);
}

function clearTimer(t: ReturnType<typeof setTimeout> | null): null {
  if (t) clearTimeout(t);
  return null;
}

function clearKeepalive(): void {
  if (keepaliveTimer) {
    clearInterval(keepaliveTimer);
    keepaliveTimer = null;
  }
}

function clearReconnectTimers(): void {
  reconnectTimer = clearTimer(reconnectTimer);
  if (reconnectCountdownTimer) {
    clearInterval(reconnectCountdownTimer);
    reconnectCountdownTimer = null;
  }
}

function sendFrame(frame: LogsWsFrameUp): boolean {
  if (!ws || ws.readyState !== WebSocket.OPEN) return false;
  try {
    ws.send(JSON.stringify(frame));
    return true;
  } catch {
    return false;
  }
}

function closeSocket(reason: string): void {
  if (!ws) return;
  const sock = ws;
  ws = null;
  try {
    sock.close(1000, reason);
  } catch {
    /* ignore */
  }
}

function scheduleReconnect(): void {
  clearReconnectTimers();
  if (!tokenProvider) return;

  // El bus nunca respondió: no hay nada a lo que reconectarse. Cortar acá
  // deja el histórico intacto y sin ruido en consola.
  if (!everReady && state.attempt + 1 >= UNAVAILABLE_AFTER_ATTEMPTS) {
    patchState({ status: "unavailable", reconnectInSec: null });
    return;
  }

  const attempt = state.attempt;
  const delayMs = backoffFor(attempt);
  patchState({
    status: "reconnecting",
    reconnectInSec: Math.round(delayMs / 1000),
    attempt: attempt + 1,
  });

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
  if (
    ws &&
    (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)
  ) {
    return;
  }
  if (!tokenProvider) return;
  if (!MCP_WS_URL) {
    patchState({ status: "unavailable" });
    return;
  }

  intentionalClose = false;
  patchState({ status: "connecting", reconnectInSec: null });

  let sock: WebSocket;
  try {
    // Modo local: en vez de abrir un socket real se instancia el bus mock,
    // que habla el mismo protocolo de frames. Para volver a un bus real,
    // cambiar por `new WebSocket(MCP_WS_URL)`.
    sock = openMockWebSocket(MCP_WS_URL);
  } catch {
    // Constructor fallido: URL mal formada o esquema bloqueado. No hay
    // reintento que lo arregle.
    patchState({ status: "unavailable" });
    return;
  }
  ws = sock;

  sock.addEventListener("open", () => {
    const token = tokenProvider?.() ?? null;
    if (!token) {
      patchState({ status: "auth_failed" });
      closeSocket("no-token");
      return;
    }
    patchState({ status: "authenticating" });
    sendFrame({ type: "auth", token });
    authTimer = clearTimer(authTimer);
    authTimer = setTimeout(() => {
      if (state.status === "authenticating") {
        // El server ya debería haber cerrado con 4408; si no lo hizo,
        // forzamos el cierre para no quedar colgados en `authenticating`.
        closeSocket("auth-timeout");
      }
    }, AUTH_TIMEOUT_MS);
  });

  sock.addEventListener("message", (ev) => handleMessage(ev.data));

  sock.addEventListener("close", (ev) => {
    clearKeepalive();
    authTimer = clearTimer(authTimer);
    ws = null;

    if (intentionalClose) {
      intentionalClose = false;
      return;
    }

    switch (ev.code) {
      case 4400:
        console.warn("[logsWs] frame inválido rechazado por el server");
        patchState({ status: "protocol_error", reconnectInSec: null });
        return;
      case 4401:
        patchState({ status: "auth_failed", reconnectInSec: null });
        return;
      case 4403:
        patchState({ status: "forbidden", reconnectInSec: null });
        return;
      default:
        break;
    }
    scheduleReconnect();
  });

  sock.addEventListener("error", () => {
    // El `close` llega igual después; no programamos el reconnect acá para
    // no duplicar el schedule.
  });
}

function handleMessage(raw: unknown): void {
  if (typeof raw !== "string") return;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    console.warn("[logsWs] frame no-JSON ignorado");
    return;
  }
  if (!parsed || typeof parsed !== "object" || !("type" in parsed)) return;

  const frame = parsed as LogsWsFrameDown;
  switch (frame.type) {
    case "ready": {
      everReady = true;
      authTimer = clearTimer(authTimer);
      patchState({
        status: "subscribing",
        attempt: 0,
        reconnectInSec: null,
      });
      startKeepalive();
      if (desiredTopics.length > 0) {
        sendFrame({ type: "subscribe", topics: desiredTopics });
      } else {
        patchState({ status: "live", topics: [] });
      }
      return;
    }
    case "subscribed": {
      // Set completo vigente: se adopta tal cual en vez de mergear.
      const topics = Array.isArray(frame.topics) ? frame.topics : [];
      patchState({ status: "live", topics });
      return;
    }
    case "event": {
      const data = frame.data as LogLine | undefined;
      if (!data || typeof data.ts !== "string") return;
      emit({ kind: "line", line: toLogLineVM(data, "live") });
      return;
    }
    case "lag": {
      lagSeq += 1;
      const at = new Date().toISOString();
      patchState({ lastLagAt: at });
      emit({
        kind: "lag",
        mark: { id: `lag-${lagSeq}-${at}`, topic: frame.topic, at },
      });
      return;
    }
    case "pong":
      return;
    case "error": {
      const msg =
        typeof frame.message === "string" ? frame.message : "error del bus";
      if (/auth/i.test(msg)) {
        patchState({ status: "auth_failed" });
        return;
      }
      console.warn("[logsWs] error del server:", msg);
      return;
    }
    default:
      return;
  }
}

function startKeepalive(): void {
  clearKeepalive();
  keepaliveTimer = setInterval(() => {
    sendFrame({ type: "ping" });
  }, KEEPALIVE_INTERVAL_MS);
}

export const logsWs = {
  getState(): LogsWsState {
    return state;
  },

  /** Cambios de ESTADO de la conexión — no de datos. */
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  /** Chorro de líneas y marcas de lag, fuera de React. El consumidor las
   *  acumula y las vuelca por lotes. */
  onEvent(cb: (payload: LogsWsPayload) => void): () => void {
    eventListeners.add(cb);
    return () => {
      eventListeners.delete(cb);
    };
  },

  /** Abre la conexión si no está abierta. Idempotente. Desde un estado
   *  terminal (`auth_failed`, `forbidden`, `protocol_error`, `unavailable`)
   *  se toma como reintento explícito del usuario y se resetea el contador.
   */
  connect(getToken: () => string | null): void {
    tokenProvider = getToken;
    const isTerminal =
      state.status === "auth_failed" ||
      state.status === "forbidden" ||
      state.status === "protocol_error" ||
      state.status === "unavailable";
    if (isTerminal) {
      everReady = false;
      setState({ ...INITIAL_STATE, topics: state.topics });
    }
    clearReconnectTimers();
    openSocket();
  },

  /** Cierra y resetea. La consola es scoped a la vista: al desmontarse no
   *  tiene sentido sostener el chorro de eventos (a diferencia del chat, que
   *  sobrevive al cambio de ruta porque el server modela la sesión). */
  disconnect(): void {
    clearReconnectTimers();
    clearKeepalive();
    authTimer = clearTimer(authTimer);
    tokenProvider = null;
    desiredTopics = [];
    everReady = false;
    intentionalClose = true;
    closeSocket("manual");
    setState(INITIAL_STATE);
  },

  /** Fija el set de topics deseado. Manda el diff cuando hay conexión viva;
   *  si todavía no la hay, queda pendiente y se envía en el próximo `ready`.
   */
  setTopics(topics: string[]): void {
    const next = [...new Set(topics)];
    const prev = desiredTopics;
    desiredTopics = next;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (state.status !== "live" && state.status !== "subscribing") return;

    const removed = prev.filter((t) => !next.includes(t));
    const added = next.filter((t) => !prev.includes(t));
    if (removed.length > 0) sendFrame({ type: "unsubscribe", topics: removed });
    if (added.length > 0) sendFrame({ type: "subscribe", topics: next });
  },
};
