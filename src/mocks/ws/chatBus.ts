// Servidor mock del chat IA (`/ws/chat`).
//
// Respeta el protocolo del ViewContainerDoc: auth como primer frame, `ready`
// con la conversación activa, streaming del assistant por chunks y `result`
// con los totales del turno. Al cerrar el turno persiste user + assistant en
// el mismo store que lee el historial REST, así que recargar la página deja
// ver la conversación completa.
//
// Las respuestas no son de un modelo: son plantillas que consultan el dataset
// en memoria. Alcanzan para recorrer la UI del chat con contenido coherente.

import { CHAT_TIER, activeConversation, appendChatMessage } from "../data/misc";
import { frontendProjects, services } from "../data/catalog";
import { mounts } from "../data/infra";
import { designJobs, featureJobs, fixJobs, triageJobs } from "../data/pipeline";
import { isTerminal, plans } from "../data/plans";
import type { MockSocketContext, MockSocketServer } from "./mockSocket";

/** Milisegundos entre chunks del streaming. */
const CHUNK_DELAY_MS = 45;
/** Tamaño aproximado de cada chunk, en caracteres. */
const CHUNK_SIZE = 18;

interface ChatState {
  authed: boolean;
  conversationId: number | null;
  busy: boolean;
  tokensUsed: number;
}

function stateOf(ctx: MockSocketContext): ChatState {
  return (ctx.state.chat ??= {
    authed: false,
    conversationId: null,
    busy: false,
    tokensUsed: 0,
  }) as ChatState;
}

// ---- Generación de respuestas -------------------------------------------

function countOpen(kind: string): number {
  return plans.filter((p) => p.kind === kind && !isTerminal(p.status)).length;
}

function answerFor(question: string): { text: string; tool?: string } {
  const q = question.toLowerCase();

  if (/\bbug/.test(q)) {
    const open = plans.filter((p) => p.kind === "bug" && !isTerminal(p.status));
    const top = open
      .filter((p) => p.priority === "high" || p.priority === "critical")
      .slice(0, 4);
    return {
      tool: "list_plans(kind='bug', status='open')",
      text: `Hay **${open.length} bugs abiertos** en total.\n\n${
        top.length === 0
          ? "Ninguno tiene prioridad alta o crítica ahora mismo."
          : `Los de prioridad alta/crítica son:\n\n${top
              .map((p) => `- **#${p.id}** — ${p.title} _(${p.scope_id}, ${p.priority})_`)
              .join("\n")}`
      }`,
    };
  }

  if (/pipeline|feature|design|triage/.test(q)) {
    const pending = plans.filter((p) => p.pipeline?.awaiting).length;
    return {
      tool: "get_pipeline_summary()",
      text: `Estado del pipeline:\n\n| Etapa | Jobs |\n|---|---|\n| Triage | ${triageJobs.length} |\n| Design | ${designJobs.length} |\n| Feature | ${featureJobs.length} |\n| Auto-fix | ${fixJobs.length} |\n\nHay **${pending} ítems** esperando una acción humana.`,
    };
  }

  if (/sandbox|mount|lease|worktree/.test(q)) {
    const free = [...mounts.entries()].filter(([, m]) => !m.lease?.held);
    const taken = [...mounts.entries()].filter(([, m]) => m.lease?.held);
    return {
      tool: "list_mounts()",
      text: `De ${mounts.size} sandboxes, **${free.length} están libres**: ${free
        .map(([slug]) => `\`${slug}\``)
        .join(", ")}.\n\n${
        taken.length === 0
          ? "Ninguno está tomado."
          : `Tomados:\n\n${taken
              .map(([slug, m]) => `- \`${slug}\` — ${m.lease?.held_label ?? "sin etiqueta"}`)
              .join("\n")}`
      }`,
    };
  }

  if (/servicio|service|catálogo|catalogo|frontend/.test(q)) {
    return {
      tool: "search_catalog()",
      text: `El catálogo tiene **${services.length} backends** y **${frontendProjects.length} frontends**.\n\n${services
        .map((s) => `- \`${s.slug}\` — ${s.name} (${s.stack})`)
        .join("\n")}`,
    };
  }

  if (/plan|tarea|task|sprint/.test(q)) {
    return {
      tool: "list_plans()",
      text: `Abiertos por tipo:\n\n- Planes: **${countOpen("plan")}**\n- Tareas: **${countOpen("task")}**\n- Feature requests: **${countOpen("feature_request")}**\n- Bugs: **${countOpen("bug")}**\n- Directivas: **${countOpen("directive")}**`,
    };
  }

  return {
    text: `Estoy corriendo en **modo local**, sin modelo detrás: mis respuestas salen de plantillas sobre el dataset en memoria.\n\nProbá preguntarme por **bugs**, el **pipeline**, los **sandboxes**, el **catálogo** o los **planes** — esas consultas sí leen los datos de verdad.`,
  };
}

/** Parte el texto en chunks respetando los límites de palabra. */
function chunkify(text: string): string[] {
  const chunks: string[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    let end = Math.min(cursor + CHUNK_SIZE, text.length);
    if (end < text.length) {
      const space = text.lastIndexOf(" ", end);
      if (space > cursor) end = space + 1;
    }
    chunks.push(text.slice(cursor, end));
    cursor = end;
  }
  return chunks;
}

// ---- Servidor ------------------------------------------------------------

export const chatBusServer: MockSocketServer = {
  onFrame(frame, ctx) {
    const state = stateOf(ctx);
    const type = frame.type;

    if (type === "auth") {
      if (typeof frame.token !== "string" || !frame.token) {
        // 1008 = policy_violation, el uso convencional del server para
        // "auth required / auth failed".
        ctx.close(1008, "auth_required");
        return;
      }
      const conversation = activeConversation();
      state.authed = true;
      state.conversationId = conversation.id;
      state.tokensUsed = conversation.tokens_total;
      ctx.send({
        type: "ready",
        model: CHAT_TIER.model,
        conversation_id: conversation.id,
        tier: CHAT_TIER.tier,
      });
      return;
    }

    if (!state.authed) {
      ctx.close(1008, "auth_required");
      return;
    }

    if (type === "keepalive") return;

    if (type === "user") {
      const text = typeof frame.text === "string" ? frame.text.trim() : "";
      if (!text) return;
      if (state.busy) {
        ctx.send({ type: "error", message: "Ya hay un turno en curso." });
        return;
      }
      state.busy = true;
      runTurn(ctx, state, text);
      return;
    }

    ctx.send({ type: "error", message: `frame desconocido: ${String(type)}` });
  },
};

function runTurn(ctx: MockSocketContext, state: ChatState, userText: string): void {
  const convId = state.conversationId!;
  appendChatMessage(convId, "user", userText);

  const { text: answer, tool } = answerFor(userText);
  const chunks = chunkify(answer);

  let delay = 350;

  if (tool) {
    ctx.timeout(() => {
      ctx.send({ type: "tool_use", id: `tool-${Date.now()}`, name: tool });
    }, delay);
    delay += 500;
    appendChatMessage(convId, "tool", tool);
  }

  for (const chunk of chunks) {
    ctx.timeout(() => ctx.send({ type: "assistant", text: chunk }), delay);
    delay += CHUNK_DELAY_MS;
  }

  ctx.timeout(() => {
    const tokensOut = Math.ceil(answer.length / 4);
    appendChatMessage(convId, "assistant", answer, tokensOut);
    state.tokensUsed += tokensOut + Math.ceil(userText.length / 4);
    state.busy = false;
    ctx.send({
      type: "result",
      text: answer,
      tokens_used: state.tokensUsed,
      token_cap: CHAT_TIER.token_cap,
    });
  }, delay + 120);
}
