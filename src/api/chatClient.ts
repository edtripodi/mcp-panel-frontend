import { mcp } from "./managementClient";
import type {
  ChatTier,
  Conversation,
  ParamsGetChatHistory,
  ParamsGetConversations,
  ResponseChatHistory,
  ResponseListConversations,
} from "../pages/Chat/types";

/** Lista las conversaciones del caller (active → obfuscated, desc por
 *  created_at). Sin params: include_obfuscated=true (default backend). */
export async function getListarConversaciones(
  params: ParamsGetConversations = {},
): Promise<ResponseListConversations> {
  const res = await mcp.get<ResponseListConversations>(
    "/api/management/chat/conversations",
    { params },
  );
  return res.data;
}

/** Mensajes de una conversación del caller en orden cronológico (paginado).
 *  Sin `conversation_id`: devuelve la conversación ACTIVA del dev. */
export async function getHistorialChat(
  params: ParamsGetChatHistory = {},
): Promise<ResponseChatHistory> {
  const res = await mcp.get<ResponseChatHistory>(
    "/api/management/chat/history",
    { params },
  );
  return res.data;
}

/** "Nueva conversación": obfusca las activas del dev y crea una nueva
 *  activa. El `model` del response es default — el tier real lo fija el
 *  supervisor al spawn por rol. */
export async function postNuevaConversacion(): Promise<Conversation> {
  const res = await mcp.post<Conversation>(
    "/api/management/chat/conversations/new",
  );
  return res.data;
}

/** Tier de chat del caller (modelo + cap). `token_cap = null` = ilimitado
 *  (admin). */
export async function getTierChat(): Promise<ChatTier> {
  const res = await mcp.get<ChatTier>("/api/management/chat/tier");
  return res.data;
}
