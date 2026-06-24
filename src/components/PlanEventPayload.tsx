import { Fragment } from "react";
import {
  tryParseBotPayload, type BotEventMetadata,
} from "../lib/parseBotEventPayload";
import { MarkdownView } from "./MarkdownView";

export interface PlanEventPayloadProps {
  kind: string;
  payload: Record<string, unknown>;
  /** Si true, kinds sin render enriquecido devuelven null en lugar del
   *  JSON dump. Pensado para timelines embebidos donde el ruido del JSON
   *  crudo distrae del hilo principal (ej. FixJobCard). Default false
   *  (PlanEventsTab quiere ver TODO para auditoría). */
  omitUnknownPayload?: boolean;
}

/** Renderiza el `payload_json` de un PlanEvent según su `kind`. Los kinds del
 *  bot auto-fix (`answered` / `need_human` / `ready_review`) y `status_changed`
 *  tienen render enriquecido (narrativa legible); el resto cae a un JSON dump
 *  salvo que `omitUnknownPayload` esté en true.
 *
 *  Para `answered` y `need_human`, si el string viene contaminado con metadata
 *  del CLI (`tryParseBotPayload`), separamos prosa de metadata y dejamos la
 *  metadata en un `<details>` colapsado.
 *
 *  Compartido entre PlanEventsTab (detalle de un plan) y FixJobCard (auto-fix
 *  tab de /bugs), donde queremos mostrar inline el razonamiento del bot sin
 *  obligar a ir al detalle del bug. */
export function PlanEventPayload({
  kind, payload, omitUnknownPayload = false,
}: PlanEventPayloadProps) {
  if (kind === "answered" && typeof payload.response_md === "string") {
    const parsed = tryParseBotPayload(payload.response_md);
    return (
      <div className="bg-default-50 rounded p-3 mt-2 space-y-2">
        <p className="text-xs font-semibold text-default-500 uppercase">
          Respuesta del bot
        </p>
        <MarkdownView source={parsed ? parsed.prose : payload.response_md} />
        {parsed && <BotMetadataDetails metadata={parsed.metadata} />}
      </div>
    );
  }
  if (kind === "need_human" && typeof payload.reason === "string") {
    const parsed = tryParseBotPayload(payload.reason);
    return (
      <div className="bg-danger-50 border border-danger-200 rounded p-3 mt-2 space-y-2">
        <p className="text-xs font-semibold text-danger-700 uppercase">
          Por qué se trabó
        </p>
        {parsed ? (
          <MarkdownView source={parsed.prose} />
        ) : (
          <p className="text-sm text-default-700 whitespace-pre-wrap">
            {payload.reason}
          </p>
        )}
        {parsed && (
          <BotMetadataDetails metadata={parsed.metadata} accent="danger" />
        )}
      </div>
    );
  }
  if (kind === "ready_review") {
    const branch = typeof payload.branch === "string" ? payload.branch : null;
    const commit = typeof payload.commit === "string" ? payload.commit : null;
    return (
      <div className="bg-warning-50 border border-warning-200 rounded p-3 mt-2 space-y-1">
        <p className="text-xs font-semibold text-warning-700 uppercase">
          Listo para mergear
        </p>
        {branch && (
          <p className="text-xs">
            <span className="text-default-500">Branch:</span>{" "}
            <code>{branch}</code>
          </p>
        )}
        {commit && (
          <p className="text-xs">
            <span className="text-default-500">Commit:</span>{" "}
            <code>{commit.slice(0, 12)}</code>
          </p>
        )}
      </div>
    );
  }
  if (kind === "status_changed") {
    const from = typeof payload.from === "string" ? payload.from : null;
    const to = typeof payload.to === "string" ? payload.to : null;
    if (from || to) {
      return (
        <p className="text-xs text-default-600 mt-1">
          {from && <code>{from}</code>}
          {from && to && " → "}
          {to && <code>{to}</code>}
        </p>
      );
    }
  }
  if (omitUnknownPayload) return null;
  return (
    <pre className="text-xs bg-default-50 text-default-700 p-2 rounded mt-2 overflow-x-auto">
      {JSON.stringify(payload, null, 2)}
    </pre>
  );
}

const NUM_FORMATTER = new Intl.NumberFormat("es-AR");
const USD_FORMATTER = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

interface MetadataRow {
  label: string;
  value: string;
}

function buildRows(meta: BotEventMetadata): MetadataRow[] {
  const rows: MetadataRow[] = [];
  if (meta.model) rows.push({ label: "Modelo", value: meta.model });
  if (meta.stopReason) rows.push({ label: "Stop reason", value: meta.stopReason });
  if (meta.terminalReason) {
    rows.push({ label: "Terminal reason", value: meta.terminalReason });
  }
  if (meta.totalCostUsd != null) {
    rows.push({ label: "Costo", value: USD_FORMATTER.format(meta.totalCostUsd) });
  }
  if (meta.inputTokens != null) {
    rows.push({ label: "Tokens entrada", value: NUM_FORMATTER.format(meta.inputTokens) });
  }
  if (meta.outputTokens != null) {
    rows.push({ label: "Tokens salida", value: NUM_FORMATTER.format(meta.outputTokens) });
  }
  if (meta.cacheReadInputTokens != null) {
    rows.push({
      label: "Cache hit",
      value: NUM_FORMATTER.format(meta.cacheReadInputTokens),
    });
  }
  if (meta.cacheCreationInputTokens != null) {
    rows.push({
      label: "Cache write",
      value: NUM_FORMATTER.format(meta.cacheCreationInputTokens),
    });
  }
  if (meta.contextWindow != null) {
    rows.push({
      label: "Context window",
      value: NUM_FORMATTER.format(meta.contextWindow),
    });
  }
  if (meta.maxOutputTokens != null) {
    rows.push({
      label: "Max output",
      value: NUM_FORMATTER.format(meta.maxOutputTokens),
    });
  }
  if (meta.webSearchRequests != null && meta.webSearchRequests > 0) {
    rows.push({ label: "Web search", value: String(meta.webSearchRequests) });
  }
  if (meta.webFetchRequests != null && meta.webFetchRequests > 0) {
    rows.push({ label: "Web fetch", value: String(meta.webFetchRequests) });
  }
  if (meta.permissionDenials != null && meta.permissionDenials > 0) {
    rows.push({
      label: "Permisos denegados",
      value: String(meta.permissionDenials),
    });
  }
  if (meta.sessionId) rows.push({ label: "Session", value: meta.sessionId });
  if (meta.uuid) rows.push({ label: "UUID", value: meta.uuid });
  return rows;
}

function BotMetadataDetails({
  metadata, accent = "default",
}: {
  metadata: BotEventMetadata;
  accent?: "default" | "danger";
}) {
  const rows = buildRows(metadata);
  if (rows.length === 0) return null;
  const summaryColor = accent === "danger"
    ? "text-danger-700"
    : "text-default-500";
  const borderColor = accent === "danger"
    ? "border-danger-200"
    : "border-default-200";
  return (
    <details className={`mt-2 border-t pt-2 ${borderColor}`}>
      <summary className={`cursor-pointer text-xs select-none ${summaryColor}`}>
        Ver metadata técnica del bot
      </summary>
      <dl className="grid grid-cols-[max-content_1fr] gap-x-3 gap-y-1 mt-2 text-xs">
        {rows.map((r) => (
          <Fragment key={r.label}>
            <dt className="text-default-500">{r.label}</dt>
            <dd className="text-default-700 break-all">
              <code>{r.value}</code>
            </dd>
          </Fragment>
        ))}
      </dl>
    </details>
  );
}
