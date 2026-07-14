import { ArrowRight, Eye, PlayCircle, Sparkles, UserCog } from "lucide-react";
import { Fragment } from "react";
import {
  planKindLabel, planPriorityLabel, planStatusLabel,
} from "../api/labels";
import {
  tryParseBotPayload, type BotEventMetadata,
} from "../lib/parseBotEventPayload";
import { formatDate } from "../pages/Plans/utils/formatDateTime";
import { FriendlyPayloadTable } from "./FriendlyPayloadTable";
import { MarkdownView } from "./MarkdownView";

export interface PlanEventPayloadProps {
  kind: string;
  /** Puede venir null desde el BE (ej. `viewed`, `started_work`). El renderer
   *  emite prose contextual para esos kinds y `null` para los que no tienen
   *  nada útil que agregar. */
  payload: Record<string, unknown> | null;
  /** Si true, kinds sin render enriquecido caen al renderer genérico
   *  silencioso (null) en vez de mostrar la tabla clave/valor. Pensado para
   *  timelines embebidos donde no queremos ruido (ej. FixJobCard). Default
   *  false (PlanEventsTab quiere ver TODO el detalle). */
  omitUnknownPayload?: boolean;
}

/** Renderiza el `payload_json` de un PlanEvent según su `kind`. Cada kind
 *  conocido tiene un render dedicado (status_changed, priority_changed,
 *  deadline_changed, created, claimed, assigned, derivated, fixed, comment,
 *  reopened, triage_ai, answered, need_human, ready_review). Lo desconocido
 *  cae a una tabla clave/valor humanizada — nunca a JSON crudo.
 *
 *  Compartido entre PlanEventsTab (detalle de un plan/bug) y FixJobCard
 *  (auto-fix tab de /bugs). */
export function PlanEventPayload({
  kind, payload, omitUnknownPayload = false,
}: PlanEventPayloadProps) {
  // Prose para kinds que suelen venir con payload null. Los kinds con datos
  // caen en los `if` de abajo y usan `payload` con narrowing por typeof.
  if (!payload || Object.keys(payload).length === 0) {
    if (kind === "viewed") {
      return (
        <p className="text-xs text-default-500 italic mt-1 flex items-center gap-1">
          <Eye size={12} className="text-default-400" />
          Abrió el detalle del plan.
        </p>
      );
    }
    if (kind === "started_work") {
      return (
        <p className="text-xs text-default-600 mt-1 flex items-center gap-1">
          <PlayCircle size={12} className="text-primary" />
          Empezó a trabajar en el plan.
        </p>
      );
    }
    return null;
  }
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
  if (kind === "need_human") {
    const reason = asString(payload.reason);
    const fromStatus = asString(payload.from_status);
    if (!reason && !fromStatus) return null;
    const parsed = reason ? tryParseBotPayload(reason) : null;
    return (
      <div className="bg-danger-50 border border-danger-200 rounded p-3 mt-2 space-y-2">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-xs font-semibold text-danger-700 uppercase">
            Por qué se trabó
          </p>
          {fromStatus && (
            <span className="text-xs text-danger-700">
              desde <code>{planStatusLabel(fromStatus)}</code>
            </span>
          )}
        </div>
        {reason && (parsed ? (
          <MarkdownView source={parsed.prose} />
        ) : (
          <p className="text-sm text-default-700 whitespace-pre-wrap">
            {reason}
          </p>
        ))}
        {parsed && (
          <BotMetadataDetails metadata={parsed.metadata} accent="danger" />
        )}
      </div>
    );
  }
  if (kind === "ready_review" || kind === "awaiting_merge") {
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
  if (kind === "reclassified" || kind === "reclassify" || kind === "kind_changed") {
    return <ReclassifyBlock payload={payload} />;
  }
  if (kind === "status_changed") {
    return (
      <FromToInline
        from={asString(payload.from)}
        to={asString(payload.to)}
        formatter={planStatusLabel}
      />
    );
  }
  if (kind === "priority_changed") {
    return (
      <FromToInline
        from={asString(payload.from)}
        to={asString(payload.to)}
        formatter={(v) => planPriorityLabel(v)}
      />
    );
  }
  if (kind === "deadline_changed") {
    return (
      <FromToInline
        from={asString(payload.from)}
        to={asString(payload.to)}
        formatter={(v) => (v ? formatDate(v) : "Sin deadline")}
        asCode={false}
      />
    );
  }
  if (kind === "created") {
    const priority = asString(payload.priority);
    const team = asString(payload.assigned_team_role_slug);
    const sprintId = typeof payload.sprint_id === "number"
      ? payload.sprint_id
      : null;
    if (!priority && !team && sprintId == null) return null;
    return (
      <dl className="mt-1 grid grid-cols-[max-content_1fr] gap-x-3 gap-y-0.5 text-xs">
        {priority && (
          <>
            <dt className="text-default-500">Prioridad inicial</dt>
            <dd className="text-default-700">{planPriorityLabel(priority)}</dd>
          </>
        )}
        {team && (
          <>
            <dt className="text-default-500">Equipo asignado</dt>
            <dd className="text-default-700"><code>{team}</code></dd>
          </>
        )}
        {sprintId != null && (
          <>
            <dt className="text-default-500">Sprint inicial</dt>
            <dd className="text-default-700"><code>#{sprintId}</code></dd>
          </>
        )}
      </dl>
    );
  }
  if (kind === "triage_job_queued") {
    const service = asString(payload.service_slug);
    if (!service) return null;
    return (
      <p className="text-xs text-default-600 mt-1">
        Encolado al triage IA sobre <code>{service}</code>.
      </p>
    );
  }
  if (kind === "triage_routed") {
    const classification = asString(payload.classification);
    const to = asString(payload.to);
    if (!classification && !to) return null;
    return (
      <div className="bg-secondary-50 border border-secondary-200 rounded p-3 mt-2 space-y-1">
        <div className="flex items-center gap-2">
          <Sparkles size={14} className="text-secondary-700 shrink-0" />
          <p className="text-xs font-semibold text-secondary-700 uppercase">
            Ruteo del triage IA
          </p>
        </div>
        {classification && (
          <p className="text-xs text-secondary-700">
            <span className="text-secondary-500">Clasificación:</span>{" "}
            <span className="font-medium">{classification}</span>
          </p>
        )}
        {to && (
          <p className="text-xs text-secondary-700 flex items-center gap-1">
            <span className="text-secondary-500">Enrutado a:</span>
            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-secondary-100 text-secondary-700 font-medium">
              {planKindLabel(to)}
            </span>
          </p>
        )}
      </div>
    );
  }
  if (kind === "claimed" || kind === "assigned" || kind === "derivated") {
    const team = asString(payload.team_role_slug);
    if (!team) return null;
    return (
      <p className="text-xs text-default-600 mt-1">
        Equipo: <code>{team}</code>
      </p>
    );
  }
  if (kind === "fixed") {
    const sha = asString(payload.commit_sha);
    const summary = asString(payload.summary_md);
    const fromStatus = asString(payload.from_status);
    if (!sha && !summary && !fromStatus) return null;
    return (
      <div className="bg-success-50 border border-success-200 rounded p-3 mt-2 space-y-2">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-xs font-semibold text-success-700 uppercase">
            Fix aplicado
          </p>
          {fromStatus && (
            <span className="text-xs text-success-700">
              desde <code>{planStatusLabel(fromStatus)}</code>
            </span>
          )}
        </div>
        {summary && <MarkdownView source={summary} />}
        {sha && (
          <p className="text-xs text-success-700">
            Commit: <code>{sha.slice(0, 12)}</code>
          </p>
        )}
      </div>
    );
  }
  if (kind === "comment") {
    const body = asString(payload.body_md) ?? asString(payload.body);
    if (!body) return null;
    return (
      <div className="bg-default-50 rounded p-3 mt-2">
        <MarkdownView source={body} />
      </div>
    );
  }
  if (kind === "reopened") {
    const reason = asString(payload.reason);
    const fromStatus = asString(payload.from_status);
    const requeued = payload.requeued_autofix === true;
    if (!reason && !fromStatus && !requeued) return null;
    return (
      <div className="bg-warning-50 border border-warning-200 rounded p-3 mt-2 space-y-2">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-xs font-semibold text-warning-700 uppercase">
            Reabierto
          </p>
          {fromStatus && (
            <span className="text-xs text-warning-700">
              desde <code>{planStatusLabel(fromStatus)}</code>
            </span>
          )}
          {requeued && (
            <span className="text-xs text-warning-700 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-warning-100">
              <Sparkles size={11} />
              Reencolado al auto-fixer
            </span>
          )}
        </div>
        {reason && (
          <p className="text-sm text-default-700 whitespace-pre-wrap">
            {reason}
          </p>
        )}
      </div>
    );
  }
  if (kind === "fix_job_queued") {
    const service = asString(payload.service_slug);
    if (!service) return null;
    return (
      <p className="text-xs text-default-600 mt-1 flex items-center gap-1">
        <Sparkles size={12} className="text-secondary-600" />
        Encolado al bot de auto-fix sobre <code>{service}</code>.
      </p>
    );
  }
  if (kind === "autofix_claimed") {
    const service = asString(payload.service_slug);
    return (
      <p className="text-xs text-default-600 mt-1 flex items-center gap-1">
        <Sparkles size={12} className="text-secondary-600" />
        El bot tomó el plan para auto-fix
        {service && <> sobre <code>{service}</code></>}.
      </p>
    );
  }
  if (kind === "triage_ai") {
    const body = asString(payload.body_md)
      ?? asString(payload.summary_md)
      ?? asString(payload.text);
    const reclassifyTo = readReclassifyKind(payload, "to");
    const reclassifyFrom = readReclassifyKind(payload, "from");
    if (body || reclassifyTo) {
      return (
        <div className="bg-secondary-50 border border-secondary-200 rounded p-3 mt-2 space-y-2">
          <p className="text-xs font-semibold text-secondary-700 uppercase">
            Análisis IA
          </p>
          {body && <MarkdownView source={body} />}
          {reclassifyTo && (
            <ReclassifyInlineNote from={reclassifyFrom} to={reclassifyTo} />
          )}
        </div>
      );
    }
  }
  if (omitUnknownPayload) return null;
  return <FriendlyPayloadTable payload={payload} />;
}

// ---- Renderers compartidos ------------------------------------------

interface FromToInlineProps {
  from: string | null;
  to: string | null;
  formatter: (value: string) => string;
  /** Si true, los valores se envuelven en `<code>` (default true).
   *  Para fechas conviene false. */
  asCode?: boolean;
}

function FromToInline({ from, to, formatter, asCode = true }: FromToInlineProps) {
  if (!from && !to) return null;
  const wrap = (v: string) => asCode ? <code>{formatter(v)}</code> : formatter(v);
  return (
    <p className="text-xs text-default-600 mt-1">
      {from && wrap(from)}
      {from && to && " → "}
      {to && wrap(to)}
    </p>
  );
}

function asString(v: unknown): string | null {
  return typeof v === "string" && v.length > 0 ? v : null;
}

// ---- Reclassify (dedicated + triage_ai sub-note) ---------------------

const RECLASSIFY_FROM_KEYS = ["from_kind", "from", "old_kind", "previous_kind"];
const RECLASSIFY_TO_KEYS = ["to_kind", "to", "new_kind", "next_kind"];

function readReclassifyKind(
  payload: Record<string, unknown>,
  side: "from" | "to",
): string | null {
  const keys = side === "from" ? RECLASSIFY_FROM_KEYS : RECLASSIFY_TO_KEYS;
  for (const k of keys) {
    const v = payload[k];
    if (typeof v === "string" && v.length > 0) return v;
  }
  return null;
}

/** Renderer dedicado para los kinds `reclassified`/`reclassify`/`kind_changed`.
 *  El render para `triage_ai` con reclassify info usa `ReclassifyInlineNote`
 *  como sub-bloque dentro del bloque "Análisis IA". */
function ReclassifyBlock({
  payload,
}: { payload: Record<string, unknown> }) {
  const from = readReclassifyKind(payload, "from");
  const to = readReclassifyKind(payload, "to");
  const reason = asString(payload.reason_md) ?? asString(payload.reason);
  const triggeredBy = asString(payload.actor_kind) ?? asString(payload.source);
  const Icon = triggeredBy === "triage_ai" ? Sparkles : UserCog;

  if (!from && !to && !reason) return null;

  return (
    <div className="bg-secondary-50 border border-secondary-200 rounded p-3 mt-2 space-y-2">
      <div className="flex items-center gap-2">
        <Icon size={14} className="text-secondary-700 shrink-0" />
        <p className="text-xs font-semibold text-secondary-700 uppercase">
          {triggeredBy === "triage_ai" ? "Reclasificado por triage IA" : "Reclasificado"}
        </p>
      </div>
      {(from || to) && (
        <ReclassifyInlineNote from={from} to={to} compact={false} />
      )}
      {reason && <MarkdownView source={reason} />}
    </div>
  );
}

interface ReclassifyInlineNoteProps {
  from: string | null;
  to: string | null;
  /** True dentro del bloque de Análisis IA (compact: una sola línea, sin
   *  borde). False en el bloque dedicado (con borde, más prominente). */
  compact?: boolean;
}

function ReclassifyInlineNote({
  from, to, compact = true,
}: ReclassifyInlineNoteProps) {
  if (!from && !to) return null;
  const wrap = (v: string) => (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-secondary-100 text-secondary-700">
      {planKindLabel(v)}
    </span>
  );
  const content = (
    <span className="inline-flex flex-wrap items-center gap-1 text-xs text-secondary-700">
      {from && wrap(from)}
      {from && to && <ArrowRight size={12} className="text-secondary-500" />}
      {to && wrap(to)}
    </span>
  );
  if (compact) {
    return (
      <p className="text-xs text-secondary-700">
        <span className="font-medium">Tipo:</span> {content}
      </p>
    );
  }
  return content;
}

const NUM_FORMATTER = new Intl.NumberFormat("es-AR");
const USD_FORMATTER = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

// ---- Bot metadata details (compartido con answered/need_human) ------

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
