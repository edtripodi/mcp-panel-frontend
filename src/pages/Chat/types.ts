// Shapes que devuelve el management/chat/* del MCP. Mantener alineados con
// el view_container mcp::management_http::chat (plano de control REST del
// chat IA per-dev). Todos los endpoints son self-scoped: cualquier referencia
// a "dev" implica SIEMPRE el caller autenticado.

/** Estado de una conversación. Sólo las `active` siguen alimentando contexto
 *  al supervisor; `obfuscated` queda para auditoría y no se recarga al
 *  contexto del bot. */
export type ConversationStatus = "active" | "obfuscated";

export interface Conversation {
  id: number;
  dev_id: number;
  status: ConversationStatus;
  model: string;
  tokens_total: number;
  created_at: string;
  /** Backend puede no exponerlo en todos los responses (no aparece en el
   *  response_example de `/chat/conversations/new`). Se omite si no viene. */
  updated_at?: string | null;
}

/** Rol del autor del turno. `tool` corresponde a tool calls del agente
 *  (renderiza distinto del assistant común). */
export type ChatMessageRole = "user" | "assistant" | "tool";

export interface ChatMessage {
  id: number;
  conversation_id: number;
  role: ChatMessageRole;
  content: string;
  tokens_in: number | null;
  tokens_out: number | null;
  created_at: string;
}

export interface ChatTier {
  /** "admin" | "pm" | "user" según rol — el backend manda. */
  tier: string;
  /** Modelo asignado por el backend (sonnet/opus). El cliente no lo elige. */
  model: string;
  /** Tope de tokens por conversación. `null` = ilimitado (sólo admin). */
  token_cap: number | null;
}

// ---- Request params ------------------------------------------------------

export interface ParamsGetConversations {
  /** Incluir conversaciones obfuscadas (histórico). Default backend: true. */
  include_obfuscated?: boolean;
  limit?: number;
}

export interface ParamsGetChatHistory {
  /** Si se omite, el backend devuelve la conversación ACTIVA del caller. */
  conversation_id?: number;
  page?: number;
  page_size?: number;
}

// ---- Response shapes ----------------------------------------------------

export interface ResponseListConversations {
  items: Conversation[];
}

/** Contrato de lista paginado unificado (matchea el gotcha del EndpointDoc).
 *  Server-side ordena los items en orden cronológico. */
export interface ResponseChatHistory {
  items: ChatMessage[];
  total: number;
  conversation_id: number;
  page: number;
  page_size: number;
  total_pages: number;
  has_more: boolean;
}

// ---- WebSocket protocol (`wss://<host>/ws/chat`) ------------------------
// Contrato canónico en el ViewContainerDoc `mcp::management_http::chat`,
// sección "Protocolo WS". Handshake auth-first-frame; una sesión por dev_id
// server-side con keepalive TTL 60s. El WS NO ecoa el user_message (el turno
// se persiste vía REST post_message en el `result` frame).

/** Frames upstream (client → server). */
export type WsFrameUp =
  | { type: "auth"; token: string }
  | { type: "user"; text: string }
  | { type: "keepalive" };

/** Frames downstream (server → client). Los `usage` NO se reenvían al
 *  cliente — los totales aparecen sólo en `result` / `limit_reached`. */
export type WsFrameDown =
  | {
      type: "ready";
      model: string;
      conversation_id: number;
      tier: string;
    }
  | { type: "assistant"; text: string }
  | ({ type: "tool_use" } & Record<string, unknown>)
  | {
      type: "result";
      text: string;
      tokens_used: number;
      token_cap: number | null;
    }
  | ({ type: "error"; message?: string } & Record<string, unknown>)
  | { type: "limit_reached"; tokens_used: number; token_cap: number };

/** Estado del turno en curso — buffers efímeros del singleton. Al llegar
 *  `result` se vuelcan al history REST vía invalidateQueries. */
export interface ChatTurnState {
  /** Texto del user pendiente de ver ecos → optimistic bubble. */
  userText: string | null;
  /** Chunks del assistant acumulados durante el streaming. */
  assistantChunks: string[];
  /** Tool calls activos, minimalistas (chip "Tool call..."). */
  toolCalls: Array<{ id: string; label: string }>;
  /** ISO del arranque del turno (cuando el user envía). */
  startedAt: string | null;
  status: "idle" | "sending" | "streaming" | "errored";
  /** Mensaje de error del server (si `status === "errored"`). */
  error: string | null;
  /** Totales del último `result` / `limit_reached`. */
  tokensUsed: number | null;
  tokenCap: number | null;
}

export type ChatWsStatus =
  | "idle"
  | "connecting"
  | "ready"
  | "reconnecting"
  | "disconnected"
  | "auth_failed"
  | "limit_reached";

export interface ChatWsState {
  status: ChatWsStatus;
  /** `conversation_id` del último `ready` (única conv activa por dev). */
  conversationId: number | null;
  /** Modelo asignado por el supervisor al spawn (del `ready`). */
  model: string | null;
  /** Tier del caller (del `ready`). */
  tier: string | null;
  /** Countdown al próximo intento de reconexión (segundos). `null` cuando
   *  no hay reintento programado. */
  reconnectInSec: number | null;
  /** Número del intento actual — reset a 0 al `ready`. */
  attempt: number;
  turn: ChatTurnState;
  /** ISO del último turno completado (`result` recibido). Los consumidores
   *  observan este campo para disparar refetch del history REST. */
  lastCompletedAt: string | null;
}
