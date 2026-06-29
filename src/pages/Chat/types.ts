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
