// Servidor mock del bus de eventos (`/ws`) — el live tail de la consola.
//
// Implementa el protocolo completo del EndpointDoc: auth como primer frame,
// `ready`, suscripción por topic con glob, `subscribed` como set completo
// vigente, `event` por línea, `lag` de backpressure y `pong`.
//
// Las líneas se generan del mismo universo que el histórico REST, así que la
// juntura backfill↔live se ve consistente (mismo formato de `log_key`, mismos
// servicios y componentes).

import { logSources, makeLogLine } from "../data/misc";
import type { MockSocketContext, MockSocketServer } from "./mockSocket";

/** Cada cuánto se emite una línea nueva por topic suscripto. */
const EMIT_INTERVAL_MS = 1800;
/** Cada tantos ciclos se simula un `lag` (backpressure del server). */
const LAG_EVERY_N_TICKS = 40;

interface BusState {
  authed: boolean;
  topics: string[];
  ticks: number;
}

function stateOf(ctx: MockSocketContext): BusState {
  return (ctx.state.bus ??= { authed: false, topics: [], ticks: 0 }) as BusState;
}

/** ¿El topic (con glob `*`) matchea el `log_key` de una fuente? */
function topicMatches(topic: string, logKey: string): boolean {
  if (!topic.includes("*")) return topic === logKey;
  const escaped = topic.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${escaped}$`).test(logKey);
}

/** Fuentes que caen bajo el set de topics suscripto. */
function sourcesFor(topics: string[]) {
  return logSources.filter((s) => topics.some((t) => topicMatches(t, s.log_key)));
}

export const logsBusServer: MockSocketServer = {
  onFrame(frame, ctx) {
    const state = stateOf(ctx);
    const type = frame.type;

    if (type === "auth") {
      if (typeof frame.token !== "string" || !frame.token) {
        ctx.close(4401, "auth requerida");
        return;
      }
      state.authed = true;
      ctx.send({ type: "ready", dev: "dev.local", dev_id: 1 });
      startEmitting(ctx);
      return;
    }

    // Todo lo demás requiere auth previa — igual que el server real.
    if (!state.authed) {
      ctx.close(4401, "auth requerida");
      return;
    }

    if (type === "subscribe") {
      const topics = Array.isArray(frame.topics) ? (frame.topics as string[]) : [];
      // El server tiene techo de 50 topics por conexión.
      state.topics = [...new Set(topics)].slice(0, 50);
      ctx.send({ type: "subscribed", topics: state.topics });
      return;
    }

    if (type === "unsubscribe") {
      const remove = Array.isArray(frame.topics) ? (frame.topics as string[]) : [];
      state.topics = state.topics.filter((t) => !remove.includes(t));
      ctx.send({ type: "subscribed", topics: state.topics });
      return;
    }

    if (type === "ping") {
      ctx.send({ type: "pong" });
      return;
    }

    ctx.send({ type: "error", message: `frame desconocido: ${String(type)}` });
  },
};

function startEmitting(ctx: MockSocketContext): void {
  ctx.interval(() => {
    const state = stateOf(ctx);
    if (!state.authed || state.topics.length === 0) return;

    const matching = sourcesFor(state.topics);
    if (matching.length === 0) return;

    state.ticks += 1;

    // Backpressure ocasional: el server avisa que descartó eventos viejos.
    if (state.ticks % LAG_EVERY_N_TICKS === 0) {
      const src = matching[Math.floor(Math.random() * matching.length)];
      ctx.send({ type: "lag", topic: src.log_key });
      return;
    }

    // Ráfaga corta, como en un tail real: entre 1 y 3 líneas por tick.
    const burst = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < burst; i++) {
      const src = matching[Math.floor(Math.random() * matching.length)];
      ctx.send({
        type: "event",
        topic: src.log_key,
        data: makeLogLine(src.env, src.slug, src.component, 0),
      });
    }
  }, EMIT_INTERVAL_MS);
}
