import {
  PIPELINE_RUN_ORDER_BY_FIELDS,
  type PipelineCostBucket,
  type PipelineRunOrderBy,
} from "../../../../../api/types";
import {
  DEFAULT_PIPELINE_RUN_ORDER_BY,
  type PipelineRunFilters,
} from "../types/pipelineCostFilters";

export type PipelineRunEndpoint = "list" | "summary";

/** Extras del listado: orden + paginación. */
export interface PipelineRunListExtras {
  orderBy: PipelineRunOrderBy;
  page: number;
  pageSize: number;
}

/** Extras del summary: sólo el bucket temporal. **No tiene `orderBy` ni
 *  `page`** — y eso es estructural, no una omisión: el summary agrega sobre
 *  el conjunto completo, así que paginarlo u ordenarlo no significa nada. */
export interface PipelineRunSummaryExtras {
  bucket: PipelineCostBucket;
}

export type ServerParams = Record<string, string | number>;

/** Set congelado de campos ordenables, para lookup O(1). */
const ORDER_BY_SET: ReadonlySet<string> = new Set(PIPELINE_RUN_ORDER_BY_FIELDS);

/** Devuelve un `order_by` que el backend acepta seguro.
 *
 *  Existe porque el backend responde **400 `invalid_order_by`** ante un campo
 *  fuera de la whitelist — no degrada a un default. Un bookmark viejo con un
 *  campo que se removió rompería la vista entera, así que acá cae al default
 *  en silencio.
 *
 *  Se llama en **un solo lugar**: al hidratar de la URL. Los headers de
 *  columna nunca escriben string libre (mapean por `COLUMN_TO_ORDER_BY`), así
 *  que la URL es el único vector posible. El `queryFn` recibe siempre un valor
 *  ya saneado y no re-valida. */
export function sanitizePipelineRunOrderBy(
  raw: string | null | undefined,
): PipelineRunOrderBy {
  if (!raw) return DEFAULT_PIPELINE_RUN_ORDER_BY;
  const field = raw.startsWith("-") ? raw.slice(1) : raw;
  if (!ORDER_BY_SET.has(field)) return DEFAULT_PIPELINE_RUN_ORDER_BY;
  return raw as PipelineRunOrderBy;
}

/** CSV: sólo si hay algo. El backend parte por coma. */
function csvParam(out: ServerParams, key: string, values: string[]) {
  const clean = values.map((v) => v.trim()).filter((v) => v !== "");
  if (clean.length > 0) out[key] = clean.join(",");
}

function strParam(out: ServerParams, key: string, value: string) {
  const clean = value.trim();
  if (clean !== "") out[key] = clean;
}

/** Umbral numérico. **Único punto donde el `string` del filtro se vuelve
 *  `number`**, con guard: un valor a medio tipear (`""`, `"-"`, `"1e"`) se
 *  omite en vez de viajar como `NaN` y hacerle tirar 400 al backend. */
function numParam(out: ServerParams, key: string, value: string) {
  const clean = value.trim();
  if (clean === "") return;
  const n = Number(clean);
  if (!Number.isFinite(n)) return;
  out[key] = n;
}

/** Booleano de opt-in: viaja **sólo si es `true`**. En `false` es el neutro y
 *  mandarlo sería ruido en el querystring. */
function boolParam(out: ServerParams, key: string, value: boolean) {
  if (value) out[key] = "true";
}

export function pipelineRunFiltersToServerParams(
  f: PipelineRunFilters,
  endpoint: "list",
  extras: PipelineRunListExtras,
): ServerParams;
export function pipelineRunFiltersToServerParams(
  f: PipelineRunFilters,
  endpoint: "summary",
  extras: PipelineRunSummaryExtras,
): ServerParams;
/** Traduce el objeto de filtros a los query params del backend.
 *
 *  Las dos sobrecargas hacen que el branch `"summary"` **no pueda**
 *  estructuralmente mandar `order_by`/`page`/`page_size`: no están en el tipo
 *  de sus extras. Es la garantía de que los dos endpoints reciben exactamente
 *  el mismo conjunto de filtros de dominio y por eso las cifras cierran entre
 *  la tabla y el dashboard. */
export function pipelineRunFiltersToServerParams(
  f: PipelineRunFilters,
  endpoint: PipelineRunEndpoint,
  extras: PipelineRunListExtras | PipelineRunSummaryExtras,
): ServerParams {
  const out: ServerParams = {};

  // Sólo `kind` y `outcome` aceptan CSV. `plan_status`/`plan_priority` heredan
  // el parser escalar de `plan_filter_sql` y un CSV los hace ignorar el filtro
  // entero — sin 400. Verificado contra el backend.
  csvParam(out, "kind", f.kind);
  csvParam(out, "outcome", f.outcome);
  strParam(out, "plan_status", f.planStatus);
  strParam(out, "plan_priority", f.planPriority);

  strParam(out, "service_slug", f.serviceSlug);
  strParam(out, "started_since", f.startedSince);
  strParam(out, "started_until", f.startedUntil);
  strParam(out, "finished_since", f.finishedSince);
  strParam(out, "finished_until", f.finishedUntil);
  strParam(out, "scope_type", f.scopeType);
  strParam(out, "scope_id", f.scopeId);
  strParam(out, "author_email", f.authorEmail);
  strParam(out, "assignee_email", f.assigneeEmail);

  numParam(out, "cost_usd__gte", f.costUsdGte);
  numParam(out, "cost_usd__lte", f.costUsdLte);
  numParam(out, "turns__gte", f.turnsGte);
  numParam(out, "wall_time_s__gte", f.wallTimeSGte);
  numParam(out, "wall_time_s__lte", f.wallTimeSLte);
  numParam(out, "agent_time_s__gte", f.agentTimeSGte);
  numParam(out, "idle_time_s__gte", f.idleTimeSGte);
  numParam(out, "rounds__gte", f.roundsGte);
  numParam(out, "exec_count__gte", f.execCountGte);
  numParam(out, "sprint_id", f.sprintId);

  boolParam(out, "has_questions", f.hasQuestions);
  boolParam(out, "has_telemetry", f.hasTelemetry);
  boolParam(out, "work_discarded", f.workDiscarded);
  boolParam(out, "multi_worker", f.multiWorker);
  boolParam(out, "mine_only", f.mineOnly);
  boolParam(out, "awaiting_human", f.awaitingHuman);

  // ⚠ `dedupe` va al revés que el resto: el default server-side es `true`, así
  // que el valor que hay que transmitir es el `false`. Si lo mandáramos sólo
  // cuando es `true` (la regla general), apagar el dedupe desde la UI no
  // tendría ningún efecto y el user vería el costo deduplicado creyendo que
  // está viendo el crudo. Hay test de regresión sobre las dos direcciones.
  if (!f.dedupe) out.dedupe = "false";

  if (endpoint === "list") {
    const e = extras as PipelineRunListExtras;
    out.order_by = e.orderBy;
    out.page = e.page;
    out.page_size = e.pageSize;
  } else {
    const e = extras as PipelineRunSummaryExtras;
    out.bucket = e.bucket;
  }

  return out;
}

/** Huella estable de los filtros para las query keys de TanStack.
 *
 *  Los arrays se ordenan antes de serializar: sin eso, `kind: ["a","b"]` y
 *  `["b","a"]` — el mismo filtro para el backend — generarían dos entradas de
 *  cache distintas y un refetch al alpedo cada vez que el user toca los chips
 *  en otro orden. */
export function pipelineRunFiltersFingerprint(f: PipelineRunFilters): string {
  const normalized: Record<string, unknown> = {};
  for (const key of Object.keys(f).sort()) {
    const value = (f as unknown as Record<string, unknown>)[key];
    normalized[key] = Array.isArray(value) ? [...value].sort() : value;
  }
  return JSON.stringify(normalized);
}
