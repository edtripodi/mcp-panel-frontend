// Parser heurístico para payloads contaminados del bot auto-fix.
//
// El bot serializa toda la metadata del CLI (stop_reason / session_id / usage
// / modelUsage / etc.) dentro del MISMO string que la prosa de `reason`
// (en eventos `need_human`) o `response_md` (en `answered`). El resultado es
// ilegible: prosa enterrada arriba seguida de un blob JSON-ish.
//
// La cadena contaminada matchea el patrón:
//   <prosa-json-escapeada>","stop_reason":...,"uuid":"..."}
//
// Estrategia: wrappear como objeto JSON válido (`{"reason":"<crudo-sin-}>`)
// y JSON.parse. Si parsea, separamos prosa del resto y mapeamos a un shape
// estructurado. Si no, devolvemos null y el caller cae al render legacy.
//
// Fix correcto vive en el bot (no contaminar el campo). Mientras tanto, esto
// limpia eventos retroactivos y futuros sin esperar al backend.

export interface BotEventMetadata {
  model?: string;
  stopReason?: string;
  terminalReason?: string;
  totalCostUsd?: number;
  sessionId?: string;
  uuid?: string;
  inputTokens?: number;
  outputTokens?: number;
  cacheReadInputTokens?: number;
  cacheCreationInputTokens?: number;
  contextWindow?: number;
  maxOutputTokens?: number;
  webSearchRequests?: number;
  webFetchRequests?: number;
  permissionDenials?: number;
}

export interface ParsedBotPayload {
  prose: string;
  metadata: BotEventMetadata;
}

const CONTAMINATION_MARKER = '","stop_reason":';

export function tryParseBotPayload(raw: unknown): ParsedBotPayload | null {
  if (typeof raw !== "string") return null;
  if (!raw.includes(CONTAMINATION_MARKER)) return null;
  const trimmed = raw.endsWith("}") ? raw.slice(0, -1) : raw;
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(`{"reason":"${trimmed}}`) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (typeof parsed.reason !== "string") return null;
  return { prose: parsed.reason, metadata: extractMetadata(parsed) };
}

function extractMetadata(parsed: Record<string, unknown>): BotEventMetadata {
  const meta: BotEventMetadata = {};

  if (typeof parsed.stop_reason === "string") meta.stopReason = parsed.stop_reason;
  if (typeof parsed.terminal_reason === "string") {
    meta.terminalReason = parsed.terminal_reason;
  }
  if (typeof parsed.total_cost_usd === "number") {
    meta.totalCostUsd = parsed.total_cost_usd;
  }
  if (typeof parsed.session_id === "string") meta.sessionId = parsed.session_id;
  if (typeof parsed.uuid === "string") meta.uuid = parsed.uuid;

  const usage = asRecord(parsed.usage);
  if (usage) {
    if (typeof usage.input_tokens === "number") meta.inputTokens = usage.input_tokens;
    if (typeof usage.output_tokens === "number") meta.outputTokens = usage.output_tokens;
    if (typeof usage.cache_read_input_tokens === "number") {
      meta.cacheReadInputTokens = usage.cache_read_input_tokens;
    }
    if (typeof usage.cache_creation_input_tokens === "number") {
      meta.cacheCreationInputTokens = usage.cache_creation_input_tokens;
    }
    const tools = asRecord(usage.server_tool_use);
    if (tools) {
      if (typeof tools.web_search_requests === "number") {
        meta.webSearchRequests = tools.web_search_requests;
      }
      if (typeof tools.web_fetch_requests === "number") {
        meta.webFetchRequests = tools.web_fetch_requests;
      }
    }
  }

  const modelUsage = asRecord(parsed.modelUsage);
  if (modelUsage) {
    const keys = Object.keys(modelUsage);
    if (keys.length > 0) {
      meta.model = keys[0];
      const info = asRecord(modelUsage[keys[0]]);
      if (info) {
        if (typeof info.contextWindow === "number") meta.contextWindow = info.contextWindow;
        if (typeof info.maxOutputTokens === "number") {
          meta.maxOutputTokens = info.maxOutputTokens;
        }
      }
    }
  }

  const denials = parsed.permission_denials;
  if (Array.isArray(denials)) meta.permissionDenials = denials.length;

  return meta;
}

function asRecord(v: unknown): Record<string, unknown> | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  return v as Record<string, unknown>;
}
