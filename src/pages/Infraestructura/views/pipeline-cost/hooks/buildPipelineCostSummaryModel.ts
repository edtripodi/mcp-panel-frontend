import type {
  PipelineCostPhaseEntry,
  PipelineCostServiceEntry,
  PipelineCostSummaryResponse,
} from "../../../../../api/types";
import type {
  PipelineCostSlice,
  PipelineCostSummaryModel,
  PipelineDuplicatesModel,
  PipelineTimeComposition,
} from "../types/pipelineRunModel";
import { STAGE_LABEL, STAGE_ORDER } from "../utils/pipelineCostPalette";

/** Divide sin producir `NaN` ni `Infinity`. Los charts dibujan estos números
 *  como coordenadas SVG: un `NaN` no lanza, deja un path vacío y el chart
 *  aparece en blanco sin ningún error en consola. */
function safeDiv(a: number, b: number): number {
  if (!Number.isFinite(a) || !Number.isFinite(b) || b === 0) return 0;
  const r = a / b;
  return Number.isFinite(r) ? r : 0;
}

/** Normaliza cualquier número que venga del backend. `null`/`undefined`/`NaN`
 *  colapsan a 0 — acá sí es correcto: son agregados, no campos donde `null`
 *  signifique algo distinto de 0 (eso pasa en `PipelineRunListItem`). */
function num(v: number | null | undefined): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

/** Ordena por costo desc, y a igual costo alfabéticamente para que el orden
 *  sea determinístico (dos entradas en US$0 no se pueden intercambiar entre
 *  renders — haría parpadear la legend). */
function byCostDesc(a: PipelineCostSlice, b: PipelineCostSlice): number {
  if (b.costUsd !== a.costUsd) return b.costUsd - a.costUsd;
  return a.key.localeCompare(b.key);
}

/** Completa `avgCostPerUnit` y `pct` una vez conocido el total de la dimensión. */
function finalize(
  slices: Omit<PipelineCostSlice, "avgCostPerUnit" | "pct">[],
): PipelineCostSlice[] {
  const total = slices.reduce((acc, s) => acc + s.costUsd, 0);
  return slices.map((s) => ({
    ...s,
    avgCostPerUnit: safeDiv(s.costUsd, s.count),
    pct: safeDiv(s.costUsd, total) * 100,
  }));
}

/** `by_service` → slices. Adapta la forma `{runs, turns, agent_time_s,
 *  idle_time_s}`.
 *
 *  ⚠ **NO filtra las entradas en US$0.** `mcp` aparece con `cost_usd: 0`
 *  porque es auto-consumido; si lo sacáramos, un service real desaparecería
 *  de la vista y se leería como un bug de datos. No genera arco en la dona,
 *  pero sí fila en la legend. */
function servicesToSlices(
  by: Record<string, PipelineCostServiceEntry> | null | undefined,
): PipelineCostSlice[] {
  const raw = Object.entries(by ?? {}).map(([key, e]) => ({
    key,
    label: key,
    costUsd: num(e?.cost_usd),
    count: num(e?.runs),
    turns: num(e?.turns),
    durationS: num(e?.agent_time_s),
    idleS: num(e?.idle_time_s),
  }));
  return finalize(raw).sort(byCostDesc);
}

/** `by_stage` / `by_phase` / `by_model` → slices. Adapta la forma
 *  `{count, num_turns, duration_s}` — distinta de la de `by_service`. */
function phaseEntriesToSlices(
  by: Record<string, PipelineCostPhaseEntry> | null | undefined,
  labels?: Record<string, string>,
): Omit<PipelineCostSlice, "avgCostPerUnit" | "pct">[] {
  return Object.entries(by ?? {}).map(([key, e]) => ({
    key,
    label: labels?.[key] ?? key,
    costUsd: num(e?.cost_usd),
    count: num(e?.count),
    turns: num(e?.num_turns),
    durationS: num(e?.duration_s),
    idleS: 0,
  }));
}

/** Etapas en **orden de flujo real** (`triage → design → fix/execute →
 *  validate → verify → document`), no alfabético ni por costo: el chart de
 *  etapas se lee como el recorrido del ticket. Una etapa desconocida va al
 *  final en vez de romper el orden. */
function stagesToSlices(
  by: Record<string, PipelineCostPhaseEntry> | null | undefined,
): PipelineCostSlice[] {
  return finalize(phaseEntriesToSlices(by, STAGE_LABEL)).sort((a, b) => {
    const oa = STAGE_ORDER[a.key] ?? 99;
    const ob = STAGE_ORDER[b.key] ?? 99;
    if (oa !== ob) return oa - ob;
    return a.key.localeCompare(b.key);
  });
}

function modelsToSlices(
  by: Record<string, PipelineCostPhaseEntry> | null | undefined,
): PipelineCostSlice[] {
  return finalize(phaseEntriesToSlices(by)).sort(byCostDesc);
}

function buildTimeComposition(
  agentRaw: number,
  wallRaw: number,
  idleRaw: number,
): PipelineTimeComposition {
  const agentS = Math.max(0, num(agentRaw));
  const idleS = Math.max(0, num(idleRaw));
  // El ancho del strip es el wall. Si el backend devolviera un wall menor que
  // agent+idle (inconsistencia de redondeo), usamos la suma: preferimos un
  // eje un poco largo antes que segmentos que se desbordan del contenedor.
  const wallS = Math.max(num(wallRaw), agentS + idleS);
  return {
    agentS,
    idleS,
    wallS,
    agentPct: safeDiv(agentS, wallS) * 100,
    idlePct: safeDiv(idleS, wallS) * 100,
  };
}

/** Serie temporal en orden cronológico ascendente.
 *
 *  El backend ya la devuelve ordenada, pero el chart posiciona el eje X por
 *  índice de array: si un día llegara fuera de orden, la línea daría un salto
 *  hacia atrás sin ningún error visible. Ordenar acá es barato y cierra ese
 *  modo de falla. `period` es `YYYY-MM-DD`, así que el orden lexicográfico
 *  ES el cronológico. */
function sortPeriods(response: PipelineCostSummaryResponse) {
  return [...(response.by_period ?? [])].sort((a, b) =>
    String(a?.period ?? "").localeCompare(String(b?.period ?? "")),
  );
}

function buildDuplicates(
  response: PipelineCostSummaryResponse,
  totalCost: number,
): PipelineDuplicatesModel {
  // ⚠ En el summary la clave de conteo es `rows`; en el detalle es `count`.
  const rows = num(response.duplicates?.rows);
  const costUsd = num(response.duplicates?.cost_usd);
  return { rows, costUsd, pctOfTotal: safeDiv(costUsd, totalCost) * 100 };
}

/** Deriva el modelo del dashboard desde la respuesta cruda de
 *  `/pipeline/runs/summary`.
 *
 *  Función **pura**: no conoce TanStack Query, no fetchea y no lee la URL.
 *  Todo lo que los charts necesitan sale de acá, así que la lógica de
 *  agrupamiento/orden/porcentajes se testea sin montar un componente.
 *
 *  Defensivo a propósito: el endpoint no está sincronizado en el catálogo del
 *  MCP, así que un campo que cambie de forma no debería dejar la página en
 *  blanco. Todo lo ausente colapsa a 0 / `[]`. */
export function buildPipelineCostSummaryModel(
  response: PipelineCostSummaryResponse,
): PipelineCostSummaryModel {
  const totals = response.totals;
  const totalCost = num(totals?.cost_usd);

  return {
    totals,
    byService: servicesToSlices(response.by_service),
    byStage: stagesToSlices(response.by_stage),
    byModel: modelsToSlices(response.by_model),
    byPeriod: sortPeriods(response),
    bucket: response.bucket ?? "day",
    dedupe: response.dedupe !== false,
    timeComposition: buildTimeComposition(
      num(totals?.agent_time_s),
      num(totals?.wall_time_s),
      num(totals?.idle_time_s),
    ),
    topRuns: response.top_runs ?? [],
    duplicates: buildDuplicates(response, totalCost),
    isEmpty: num(totals?.runs) === 0,
  };
}
