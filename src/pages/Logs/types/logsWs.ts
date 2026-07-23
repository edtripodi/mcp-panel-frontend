import type { LogLine } from "../../../api/types";

// Protocolo del bus WS del MCP (`wss://<host>/ws`). Contrato canónico en el
// EndpointDoc `mcp GET /ws`. Transporte de propósito general: el cliente se
// suscribe a topics y recibe lo que se publique en el canal Redis homónimo.
// Hoy el único productor es Vector, publicando en
// `logs.<env>.<service>.<component>`.

/** Frames upstream (cliente → server). La auth va como PRIMER frame: el
 *  browser no puede setear `Authorization` en un handshake WS, y por query
 *  string el token quedaría en los access logs de nginx. */
export type LogsWsFrameUp =
  | { type: "auth"; token: string }
  | { type: "subscribe"; topics: string[] }
  | { type: "unsubscribe"; topics: string[] }
  | { type: "ping" };

/** Frames downstream (server → cliente). */
export type LogsWsFrameDown =
  | { type: "ready"; dev: string; dev_id: number }
  /** Set COMPLETO vigente, no un delta — se adopta tal cual. */
  | { type: "subscribed"; topics: string[] }
  | { type: "event"; topic: string; data: LogLine }
  /** Backpressure: el server descartó eventos viejos de ese topic. */
  | { type: "lag"; topic: string }
  | { type: "pong" }
  | ({ type: "error"; message?: string } & Record<string, unknown>);

/** Estados de la conexión.
 *
 *  - `unavailable` es el caso de hoy: el host público no sirve el bus — el
 *    handshake muere en 404 en vez de 101 y el browser emite error+close sin
 *    código útil. Tras 2 intentos sin haber llegado nunca a `ready` se corta
 *    el loop, se avisa "sólo histórico" y el resto de la consola sigue
 *    funcionando. Cuando el `/ws` conteste se enciende solo — no hay flag
 *    que borrar. Ver `_VIEW.md` §"Cómo habilitar el live tail".
 *  - `auth_failed` (4401), `forbidden` (4403) y `protocol_error` (4400) son
 *    terminales: reintentar sólo generaría ruido. */
export type LogsWsStatus =
  | "idle"
  | "connecting"
  | "authenticating"
  | "subscribing"
  | "live"
  | "reconnecting"
  | "disconnected"
  | "auth_failed"
  | "forbidden"
  | "protocol_error"
  | "unavailable";

export interface LogsWsState {
  status: LogsWsStatus;
  /** Set vigente según el último `subscribed` del server. */
  topics: string[];
  /** ISO del último frame `lag` recibido. */
  lastLagAt: string | null;
  attempt: number;
  reconnectInSec: number | null;
}

/** Marca de backpressure para el feed. El frame `lag` no trae timestamp:
 *  se estampa al recibirlo, que es lo único que el cliente sabe. */
export interface LogsLagMark {
  id: string;
  topic: string;
  at: string;
}
