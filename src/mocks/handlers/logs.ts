// Consola de logs: catálogo de fuentes + búsqueda sobre el histórico.
//
// El live tail no pasa por acá — lo sirve el WebSocket mock (`src/mocks/ws/`),
// que genera líneas del mismo universo que este histórico.

import type {
  LogEnv,
  LogSource,
  LogSourceTree,
  ResponseBuscarLogs,
  ResponseFuentesLogs,
} from "../../api/types";
import { logHistory, logSources } from "../data/misc";
import { badRequest, qList, qNum, qStr, type MockRequest } from "../http";
import { route } from "../router";

route("GET /api/management/logs/sources", (req: MockRequest): ResponseFuentesLogs => {
  const envFilter = qStr(req, "env") as LogEnv | undefined;
  const staleMinutes = qNum(req, "stale_minutes") ?? 15;
  const staleCutoff = Date.now() - staleMinutes * 60_000;

  const filtered = logSources
    .filter((s) => !envFilter || s.env === envFilter)
    .map((s) => ({ ...s, stale: Date.parse(s.last_seen_at) < staleCutoff }));

  // `by_env` trae SIEMPRE las dos claves, aunque una quede vacía.
  const byEnv: Partial<Record<LogEnv, LogSource[]>> = {
    sandbox: filtered.filter((s) => s.env === "sandbox"),
    prod: filtered.filter((s) => s.env === "prod"),
  };

  // `tree[env][kind][slug]` con el glob por slug ya armado.
  const tree: LogSourceTree = {};
  for (const src of filtered) {
    const envBucket = (tree[src.env] ??= {});
    const kindBucket = (envBucket[src.kind] ??= {});
    const slugBucket = (kindBucket[src.slug] ??= {
      log_key_pattern: `logs.${src.env}.${src.slug}.*`,
      components: [],
    });
    slugBucket.components.push({
      component: src.component,
      log_key: src.log_key,
      stale: src.stale,
    });
  }

  return { count: filtered.length, by_env: byEnv, tree };
});

route("GET /api/management/logs", (req: MockRequest): ResponseBuscarLogs => {
  // Sin `env` explícito el server asume `sandbox` — mezclar entornos es
  // opt-in con `env=all`.
  const env = (qStr(req, "env") ?? "sandbox") as LogEnv | "all";
  const service = qStr(req, "service");
  const component = qStr(req, "component");
  const logger = qStr(req, "logger");
  const levels = qList(req, "level").map((l) => l.toUpperCase());
  const since = qStr(req, "since");
  const until = qStr(req, "until");
  const q = qStr(req, "q");
  const regexRaw = qStr(req, "regex");
  const limit = Math.min(qNum(req, "limit") ?? 200, 2000);

  let regex: RegExp | null = null;
  if (regexRaw) {
    if (regexRaw.length > 512) {
      throw badRequest("invalid_regex", "El patrón supera los 512 caracteres.");
    }
    try {
      regex = new RegExp(regexRaw, "i");
    } catch {
      throw badRequest("invalid_regex", `El patrón "${regexRaw}" no es una regex válida.`);
    }
  }

  // Sin `since`, la ventana default del server es 24h.
  const sinceMs = since ? Date.parse(since) : Date.now() - 24 * 3_600_000;
  const untilMs = until ? Date.parse(until) : Number.POSITIVE_INFINITY;

  const filtered = logHistory.filter((line) => {
    if (env !== "all" && line.env !== env) return false;
    if (service && line.service !== service) return false;
    if (component && line.component !== component) return false;
    if (logger && line.logger !== logger) return false;
    // DEBUG no se persiste: sólo llega por el WS.
    if (line.level === "DEBUG") return false;
    if (levels.length > 0 && !levels.includes(line.level.toUpperCase())) return false;

    const t = Date.parse(line.ts);
    if (t < sinceMs || t > untilMs) return false;

    if (q && !line.msg.toLowerCase().includes(q.toLowerCase())) return false;
    if (regex && !regex.test(line.msg)) return false;
    return true;
  });

  // Orden `ts DESC`, como el endpoint real.
  const sorted = filtered.slice().sort((a, b) => b.ts.localeCompare(a.ts));
  const page = sorted.slice(0, limit);

  return { count: sorted.length, logs: page };
});
