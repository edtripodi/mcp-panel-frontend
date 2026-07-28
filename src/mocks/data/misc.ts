// Chat IA, TimeWatch, consumo de LLM y generador de líneas de log.
//
// El generador de logs se comparte entre el histórico REST
// (`GET /api/management/logs`) y el WS mock del live tail, para que las líneas
// que llegan en vivo sean del mismo universo que las del backfill.

import type {
  ChatMessage,
  Conversation,
} from "../../pages/Chat/types";
import type {
  DevLlmUsageRow,
  LogEnv,
  LogLine,
  LogSource,
  TimeWatchConfig,
  TimeWatchSession,
} from "../../api/types";
import {
  CURRENT_DEV_ID,
  devs,
  fpSlugs,
  humanDevIds,
  scopes,
  serviceSlugs,
} from "./catalog";
import { plans } from "./plans";
import {
  DAY,
  HOUR,
  MINUTE,
  chance,
  int,
  isoAgo,
  isoAt,
  makeSeq,
  pick,
  rng,
} from "./rng";

// ---- Chat IA -------------------------------------------------------------

export const conversationSeq = makeSeq(600);
export const chatMessageSeq = makeSeq(70000);

export const conversations: Conversation[] = [
  {
    id: conversationSeq(),
    dev_id: CURRENT_DEV_ID,
    status: "active",
    model: "sonnet",
    tokens_total: 18_420,
    created_at: isoAgo(3 * HOUR),
    updated_at: isoAgo(12 * MINUTE),
  },
  {
    id: conversationSeq(),
    dev_id: CURRENT_DEV_ID,
    status: "obfuscated",
    model: "sonnet",
    tokens_total: 42_100,
    created_at: isoAgo(2 * DAY),
    updated_at: isoAgo(2 * DAY),
  },
  {
    id: conversationSeq(),
    dev_id: CURRENT_DEV_ID,
    status: "obfuscated",
    model: "opus",
    tokens_total: 96_800,
    created_at: isoAgo(9 * DAY),
    updated_at: isoAgo(9 * DAY),
  },
];

export const chatMessages = new Map<number, ChatMessage[]>();

const CHAT_SEED: Array<[string, string]> = [
  [
    "¿Cuántos bugs abiertos hay en billing_api?",
    "Hay 4 bugs abiertos en `billing_api`. Dos son de prioridad alta:\n\n- **#2003** — El listado paginado repite la última fila al cambiar de página\n- **#2011** — 500 al pedir el detalle de una orden cancelada\n\nLos otros dos están en `triaging`.",
  ],
  [
    "Mostrame el estado del pipeline de features",
    "El pipeline tiene 12 jobs de diseño y 14 de feature. El desglose por estado:\n\n| Etapa | En curso | Esperando humano |\n|---|---|---|\n| Triage | 3 | 1 |\n| Design | 4 | 3 |\n| Feature | 5 | 4 |\n\nHay 7 ítems esperando una acción tuya.",
  ],
  [
    "¿Qué sandbox está libre ahora?",
    "De los 6 sandboxes, 4 están libres: `catalog_api`, `identity_api`, `notifier` y `reporting_api`.\n\n`billing_api` lo tenés tomado vos y `logistics_api` está en manos del auto-fixer.",
  ],
];

function seedConversation(convId: number, pairs: Array<[string, string]>): void {
  const msgs: ChatMessage[] = [];
  let cursor = -pairs.length * 12 * MINUTE;
  for (const [user, assistant] of pairs) {
    msgs.push({
      id: chatMessageSeq(),
      conversation_id: convId,
      role: "user",
      content: user,
      tokens_in: int(20, 90),
      tokens_out: null,
      created_at: isoAt(cursor),
    });
    cursor += 40_000;
    if (chance(0.5)) {
      msgs.push({
        id: chatMessageSeq(),
        conversation_id: convId,
        role: "tool",
        content: "list_plans(scope_type='service', status='open')",
        tokens_in: null,
        tokens_out: null,
        created_at: isoAt(cursor),
      });
      cursor += 15_000;
    }
    msgs.push({
      id: chatMessageSeq(),
      conversation_id: convId,
      role: "assistant",
      content: assistant,
      tokens_in: null,
      tokens_out: int(120, 700),
      created_at: isoAt(cursor),
    });
    cursor += 8 * MINUTE;
  }
  chatMessages.set(convId, msgs);
}

seedConversation(conversations[0].id, CHAT_SEED);
seedConversation(conversations[1].id, CHAT_SEED.slice(0, 2));
seedConversation(conversations[2].id, CHAT_SEED.slice(0, 1));

/** Conversación activa del caller. Siempre hay una. */
export function activeConversation(): Conversation {
  const active = conversations.find((c) => c.status === "active");
  if (active) return active;
  const fresh: Conversation = {
    id: conversationSeq(),
    dev_id: CURRENT_DEV_ID,
    status: "active",
    model: "sonnet",
    tokens_total: 0,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  conversations.unshift(fresh);
  chatMessages.set(fresh.id, []);
  return fresh;
}

export function appendChatMessage(
  convId: number,
  role: ChatMessage["role"],
  content: string,
  tokensOut: number | null = null,
): ChatMessage {
  const msg: ChatMessage = {
    id: chatMessageSeq(),
    conversation_id: convId,
    role,
    content,
    tokens_in: role === "user" ? Math.ceil(content.length / 4) : null,
    tokens_out: tokensOut,
    created_at: new Date().toISOString(),
  };
  const list = chatMessages.get(convId) ?? [];
  list.push(msg);
  chatMessages.set(convId, list);
  const conv = conversations.find((c) => c.id === convId);
  if (conv) {
    conv.tokens_total += (msg.tokens_in ?? 0) + (msg.tokens_out ?? 0);
    conv.updated_at = msg.created_at;
  }
  return msg;
}

export const CHAT_TIER = {
  tier: "admin",
  model: "sonnet",
  token_cap: null as number | null,
};

// ---- TimeWatch -----------------------------------------------------------

export const timeSessionSeq = makeSeq(20000);

export const timeConfig: TimeWatchConfig = {
  dev_id: CURRENT_DEV_ID,
  enabled: true,
  visibility: "team",
  idle_threshold_seconds: 300,
  daily_cap_seconds: 10 * 3600,
  sources_allowed: ["agent_hook"],
  scope_overrides: [
    { scope_type: "service", scope_id: "billing_api", enabled: true },
    { scope_type: "frontend_project", scope_id: "web_admin", enabled: false },
  ],
  pause_until: null,
};

function makeSessions(dayOffset: number, n: number): TimeWatchSession[] {
  return Array.from({ length: n }, () => {
    const scope = pick(scopes);
    const plan = chance(0.6) ? pick(plans) : null;
    const started = -dayOffset * DAY - int(1, 8) * HOUR;
    const active = int(15, 140) * 60;
    return {
      id: timeSessionSeq(),
      scope_id: scope.scope_id,
      scope_type: scope.scope_type,
      total_active_seconds: active,
      related_plan_id: plan?.id ?? null,
      attribution_source: pick(["explicit", "by_scope", "by_files"]),
      started_at: isoAt(started),
      finished_at: isoAt(started + active * 1000 + int(1, 20) * MINUTE),
    } satisfies TimeWatchSession;
  });
}

export const todaySessions = makeSessions(0, int(2, 5));

/** Sesiones por día, para el timesheet semanal. Índice 0 = hoy. */
export const sessionsByDayOffset = new Map<number, TimeWatchSession[]>();
for (let d = 0; d < 14; d++) {
  const weekday = new Date(Date.now() - d * DAY).getUTCDay();
  const isWeekend = weekday === 0 || weekday === 6;
  sessionsByDayOffset.set(d, d === 0 ? todaySessions : makeSessions(d, isWeekend ? int(0, 1) : int(1, 5)));
}

// ---- Consumo de LLM ------------------------------------------------------

export const llmUsage: DevLlmUsageRow[] = devs.map((d, i) => {
  const spend = Number((rng() * 180).toFixed(2));
  const maxBudget = i % 4 === 3 ? null : [50, 100, 250, 500][i % 4];
  return {
    dev_id: d.id,
    email: d.email,
    name: d.name,
    spend,
    max_budget: maxBudget,
    has_key: d.is_enabled,
    budget_duration: "30d",
    spend_pct: maxBudget ? Number(((spend / maxBudget) * 100).toFixed(1)) : undefined,
  } satisfies DevLlmUsageRow;
});

export function llmUsageOf(devId: number): DevLlmUsageRow | undefined {
  return llmUsage.find((r) => r.dev_id === devId);
}

// ---- Logs ----------------------------------------------------------------

const COMPONENTS_BE = ["gunicorn", "celery_worker", "daphne"];
const COMPONENTS_FE = ["nginx"];
const LOGGERS = [
  "django.request",
  "django.db.backends",
  "app.services.pricing",
  "app.api.views",
  "celery.worker",
  "uvicorn.access",
];

const LOG_TEMPLATES: Array<[string, string]> = [
  ["INFO", 'GET /api/v1/items?page=2 200 in 34ms'],
  ["INFO", 'POST /api/v1/orders 201 in 128ms'],
  ["INFO", "task app.tasks.sync_catalog succeeded in 2.14s"],
  ["WARNING", "slow query: 1.9s on table order_item"],
  ["WARNING", "retrying webhook delivery (attempt 2/5)"],
  ["ERROR", "IntegrityError: duplicate key value violates unique constraint"],
  ["ERROR", "TimeoutError: upstream did not respond within 15s"],
  ["DEBUG", "cache miss for key catalog:items:page=2"],
  ["INFO", "healthcheck ok"],
  ["CRITICAL", "connection pool exhausted, shedding load"],
];

export function makeLogLine(env: LogEnv, service: string, component: string, offsetMs: number): LogLine {
  const [level, msg] = pick(LOG_TEMPLATES);
  return {
    ts: isoAt(offsetMs),
    env,
    service,
    component,
    level,
    logger: pick(LOGGERS),
    lineno: chance(0.7) ? int(10, 900) : null,
    msg,
    container_name: `${service}_${component}`,
    stream: level === "ERROR" || level === "CRITICAL" ? "stderr" : "stdout",
  };
}

/** Catálogo de fuentes: cada combinación (env, slug, component) de la que
 *  "llegaron" logs. El `log_key` es el topic del WS. */
export const logSources: LogSource[] = (() => {
  const out: LogSource[] = [];
  const envs: LogEnv[] = ["sandbox", "prod"];
  for (const env of envs) {
    for (const slug of serviceSlugs) {
      for (const component of COMPONENTS_BE) {
        if (env === "prod" && chance(0.3)) continue;
        out.push({
          env,
          kind: "be",
          slug,
          component,
          container_name: `${slug}_${component}`,
          log_key: `logs.${env}.${slug}.${component}`,
          first_seen_at: isoAgo(int(5, 13) * DAY),
          last_seen_at: isoAgo(int(1, 400) * MINUTE),
          stale: chance(0.15),
        });
      }
    }
    for (const slug of fpSlugs) {
      for (const component of COMPONENTS_FE) {
        out.push({
          env,
          kind: "fe",
          slug,
          component,
          container_name: `${slug}_${component}`,
          log_key: `logs.${env}.${slug}.${component}`,
          first_seen_at: isoAgo(int(5, 13) * DAY),
          last_seen_at: isoAgo(int(1, 400) * MINUTE),
          stale: chance(0.2),
        });
      }
    }
  }
  return out;
})();

/** Histórico sintético: se genera una vez y se filtra por query. */
export const logHistory: LogLine[] = (() => {
  const out: LogLine[] = [];
  for (const src of logSources) {
    const n = int(20, 60);
    for (let i = 0; i < n; i++) {
      out.push(makeLogLine(src.env, src.slug, src.component, -int(1, 24 * 60) * MINUTE));
    }
  }
  return out.sort((a, b) => b.ts.localeCompare(a.ts));
})();

/** Fuente aleatoria viva, para que el WS mock emita líneas plausibles. */
export function randomLiveSource(): LogSource {
  const fresh = logSources.filter((s) => !s.stale);
  return pick(fresh.length ? fresh : logSources);
}

export { humanDevIds };
