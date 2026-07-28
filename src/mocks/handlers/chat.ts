// Plano de control REST del chat IA: conversaciones, historial y tier.
//
// El turno en vivo (streaming del assistant) NO pasa por acá — lo maneja el
// WebSocket mock de `/ws/chat`, que al terminar cada turno persiste los
// mensajes en el mismo store que estos endpoints leen.

import type { ResponseChatHistory, ResponseListConversations } from "../../pages/Chat/types";
import {
  CHAT_TIER,
  activeConversation,
  chatMessages,
  conversationSeq,
  conversations,
} from "../data/misc";
import { CURRENT_DEV_ID } from "../data/catalog";
import { notFound, qBool, qNum, type MockRequest } from "../http";
import { route } from "../router";

route("GET /api/management/chat/tier", () => CHAT_TIER);

route("GET /api/management/chat/conversations", (req: MockRequest): ResponseListConversations => {
  const includeObfuscated = qBool(req, "include_obfuscated") ?? true;
  const limit = qNum(req, "limit");

  // Orden del contrato: activas primero, después obfuscadas, ambas por
  // created_at desc.
  const sorted = conversations
    .filter((c) => includeObfuscated || c.status === "active")
    .slice()
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === "active" ? -1 : 1;
      return b.created_at.localeCompare(a.created_at);
    });

  return { items: limit ? sorted.slice(0, limit) : sorted };
});

route("POST /api/management/chat/conversations/new", () => {
  // Obfusca las activas del dev y abre una nueva.
  for (const c of conversations) {
    if (c.status === "active") c.status = "obfuscated";
  }
  const created = {
    id: conversationSeq(),
    dev_id: CURRENT_DEV_ID,
    status: "active" as const,
    model: CHAT_TIER.model,
    tokens_total: 0,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  conversations.unshift(created);
  chatMessages.set(created.id, []);
  return created;
});

route("GET /api/management/chat/history", (req: MockRequest): ResponseChatHistory => {
  const requestedId = qNum(req, "conversation_id");
  const conversation = requestedId !== undefined
    ? conversations.find((c) => c.id === requestedId)
    : activeConversation();
  if (!conversation) throw notFound(`No existe la conversación #${requestedId}.`);

  const all = (chatMessages.get(conversation.id) ?? [])
    .slice()
    .sort((a, b) => a.created_at.localeCompare(b.created_at));

  const page = Math.max(1, qNum(req, "page") ?? 1);
  const pageSize = Math.min(qNum(req, "page_size") ?? 50, 200);
  const start = (page - 1) * pageSize;
  const items = all.slice(start, start + pageSize);

  return {
    items,
    total: all.length,
    conversation_id: conversation.id,
    page,
    page_size: pageSize,
    total_pages: Math.max(1, Math.ceil(all.length / pageSize)),
    has_more: start + items.length < all.length,
  };
});
