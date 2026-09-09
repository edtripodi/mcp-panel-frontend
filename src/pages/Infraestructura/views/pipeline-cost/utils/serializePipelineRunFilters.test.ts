import assert from "node:assert/strict";
import { PIPELINE_RUN_ORDER_BY_FIELDS } from "../../../../../api/types";
import {
  EMPTY_PIPELINE_RUN_FILTERS,
  hasActivePipelineRunFilters,
  type PipelineRunFilters,
} from "../types/pipelineCostFilters";
import {
  pipelineRunFiltersFingerprint,
  pipelineRunFiltersToServerParams,
  sanitizePipelineRunOrderBy,
} from "./serializePipelineRunFilters";

type Case = { name: string; run: () => void };
const cases: Case[] = [];
const test = (name: string, run: () => void) => cases.push({ name, run });

const f = (patch: Partial<PipelineRunFilters> = {}): PipelineRunFilters => ({
  ...EMPTY_PIPELINE_RUN_FILTERS,
  ...patch,
});

const LIST = { orderBy: "-cost_usd", page: 1, pageSize: 25 } as const;
const listParams = (patch: Partial<PipelineRunFilters> = {}) =>
  pipelineRunFiltersToServerParams(f(patch), "list", LIST);

// ─── CSV ───

test("csv: junta valores con coma", () => {
  const p = listParams({ kind: ["bug", "feature_request"] });
  assert.equal(p.kind, "bug,feature_request");
});

test("csv: array vacío no manda la key", () => {
  assert.equal("kind" in listParams(), false);
});

test("csv: descarta strings vacíos y espacios sueltos", () => {
  const p = listParams({ outcome: ["merged", "  ", "", " blocked "] });
  assert.equal(p.outcome, "merged,blocked");
});

test("csv: si todos los valores son basura, no manda la key", () => {
  assert.equal("outcome" in listParams({ outcome: ["", "   "] }), false);
});

// ─── Sólo `kind` y `outcome` son CSV ───
//
// `plan_status` y `plan_priority` heredan el parser escalar de
// `plan_filter_sql`. Verificado contra el backend: mandarles un CSV NO da 400
// — los ignora en silencio y devuelve el listado completo. Un multi-select ahí
// mostraría "filtrado por 2 estados" sobre 144 filas sin filtrar, que es peor
// que un error visible. Si alguien los convierte a `string[]`, esto falla.

test("plan_status / plan_priority viajan como ESCALAR, no como CSV", () => {
  const p = listParams({ planStatus: "done", planPriority: "high" });
  assert.equal(p.plan_status, "done");
  assert.equal(p.plan_priority, "high");
  assert.equal(String(p.plan_status).includes(","), false);
  assert.equal(String(p.plan_priority).includes(","), false);
});

test("plan_status / plan_priority vacíos no mandan la key", () => {
  const p = listParams({ planStatus: "", planPriority: "  " });
  assert.equal("plan_status" in p, false);
  assert.equal("plan_priority" in p, false);
});

// ─── Booleanos ───

test("booleanos: omitidos cuando son false", () => {
  const p = listParams();
  for (const k of [
    "has_questions", "has_telemetry", "work_discarded", "multi_worker",
    "mine_only", "awaiting_human",
  ]) {
    assert.equal(k in p, false, `${k} no debería viajar en false`);
  }
});

test("booleanos: enviados como 'true' cuando son true", () => {
  const p = listParams({ hasQuestions: true, workDiscarded: true });
  assert.equal(p.has_questions, "true");
  assert.equal(p.work_discarded, "true");
});

// ─── `dedupe`, la excepción ───
//
// El default server-side es `true`. Si lo tratáramos como el resto de los
// booleanos (mandar sólo en `true`), apagar el dedupe desde la UI no tendría
// efecto: el user vería el costo deduplicado creyendo ver el crudo.

test("dedupe: OMITIDO cuando es true (es el default del backend)", () => {
  assert.equal("dedupe" in listParams({ dedupe: true }), false);
});

test("dedupe: ENVIADO como 'false' cuando el user lo apaga", () => {
  assert.equal(listParams({ dedupe: false }).dedupe, "false");
});

test("dedupe: la excepción también aplica en el branch summary", () => {
  const p = pipelineRunFiltersToServerParams(f({ dedupe: false }), "summary", {
    bucket: "day",
  });
  assert.equal(p.dedupe, "false");
});

// ─── Umbrales numéricos ───

test("num: castea el string a number", () => {
  const p = listParams({ costUsdGte: "50" });
  assert.equal(p.cost_usd__gte, 50);
  assert.equal(typeof p.cost_usd__gte, "number");
});

test("num: acepta decimales y negativos bien formados", () => {
  assert.equal(listParams({ costUsdLte: "12.5" }).cost_usd__lte, 12.5);
  assert.equal(listParams({ turnsGte: "-3" }).turns__gte, -3);
});

test("num: string vacío no manda la key", () => {
  assert.equal("cost_usd__gte" in listParams({ costUsdGte: "" }), false);
});

test("num: valor no finito se OMITE, no viaja como NaN", () => {
  for (const raw of ["abc", "-", "1e", "  ", "NaN", "Infinity"]) {
    const p = listParams({ idleTimeSGte: raw });
    assert.equal(
      "idle_time_s__gte" in p,
      false,
      `"${raw}" no debería mandar la key`,
    );
  }
});

test("num: 0 SÍ viaja (es un umbral válido, no un vacío)", () => {
  assert.equal(listParams({ roundsGte: "0" }).rounds__gte, 0);
});

// ─── Extras por endpoint ───

test("list: manda order_by, page y page_size", () => {
  const p = listParams();
  assert.equal(p.order_by, "-cost_usd");
  assert.equal(p.page, 1);
  assert.equal(p.page_size, 25);
});

test("summary: NO manda order_by, page ni page_size", () => {
  const p = pipelineRunFiltersToServerParams(f(), "summary", {
    bucket: "week",
  });
  assert.equal("order_by" in p, false);
  assert.equal("page" in p, false);
  assert.equal("page_size" in p, false);
  assert.equal(p.bucket, "week");
});

test("los dos endpoints reciben los MISMOS filtros de dominio", () => {
  const filters = f({
    kind: ["bug"],
    costUsdGte: "10",
    hasQuestions: true,
    serviceSlug: "gotita",
  });
  const list = pipelineRunFiltersToServerParams(filters, "list", LIST);
  const summary = pipelineRunFiltersToServerParams(filters, "summary", {
    bucket: "day",
  });
  for (const k of ["kind", "cost_usd__gte", "has_questions", "service_slug"]) {
    assert.deepEqual(list[k], summary[k], `${k} difiere entre endpoints`);
  }
});

// ─── `order_by` ───

test("order_by: null / vacío → default", () => {
  assert.equal(sanitizePipelineRunOrderBy(null), "-last_activity_at");
  assert.equal(sanitizePipelineRunOrderBy(undefined), "-last_activity_at");
  assert.equal(sanitizePipelineRunOrderBy(""), "-last_activity_at");
});

test("order_by: campo fuera de la whitelist → default", () => {
  assert.equal(sanitizePipelineRunOrderBy("title"), "-last_activity_at");
  assert.equal(sanitizePipelineRunOrderBy("-title"), "-last_activity_at");
  assert.equal(sanitizePipelineRunOrderBy("cost_usd; DROP"), "-last_activity_at");
});

test("order_by: campo válido pasa, con y sin '-'", () => {
  assert.equal(sanitizePipelineRunOrderBy("cost_usd"), "cost_usd");
  assert.equal(sanitizePipelineRunOrderBy("-cost_usd"), "-cost_usd");
  assert.equal(sanitizePipelineRunOrderBy("generations"), "generations");
});

test("order_by: whitelist congelada contra el contrato del backend", () => {
  // Si el backend agrega o saca un campo ordenable, este test falla y obliga a
  // sincronizar el FE en vez de descubrirlo con un 400 en producción.
  assert.deepEqual([...PIPELINE_RUN_ORDER_BY_FIELDS], [
    "last_activity_at", "started_at", "finished_at", "cost_usd", "turns",
    "wall_time_s", "agent_time_s", "idle_time_s", "rounds", "exec_count",
    "questions_total", "generations",
  ]);
});

// ─── Fingerprint ───

test("fingerprint: estable ante arrays desordenados", () => {
  const a = pipelineRunFiltersFingerprint(f({ kind: ["a", "b"] }));
  const b = pipelineRunFiltersFingerprint(f({ kind: ["b", "a"] }));
  assert.equal(a, b);
});

test("fingerprint: distingue filtros realmente distintos", () => {
  const a = pipelineRunFiltersFingerprint(f({ kind: ["bug"] }));
  const b = pipelineRunFiltersFingerprint(f({ kind: ["feature_request"] }));
  assert.notEqual(a, b);
});

test("fingerprint: no depende del orden de las claves del objeto", () => {
  const a = pipelineRunFiltersFingerprint({
    ...EMPTY_PIPELINE_RUN_FILTERS,
    serviceSlug: "gotita",
    costUsdGte: "5",
  });
  const reversed = Object.fromEntries(
    Object.entries({
      ...EMPTY_PIPELINE_RUN_FILTERS,
      costUsdGte: "5",
      serviceSlug: "gotita",
    }).reverse(),
  ) as unknown as PipelineRunFilters;
  assert.equal(a, pipelineRunFiltersFingerprint(reversed));
});

// ─── `hasActivePipelineRunFilters` ───

test("activos: el estado vacío no cuenta como filtrado", () => {
  assert.equal(hasActivePipelineRunFilters(f()), false);
});

test("activos: dedupe en false SÍ cuenta (su neutro es true)", () => {
  assert.equal(hasActivePipelineRunFilters(f({ dedupe: false })), true);
  assert.equal(hasActivePipelineRunFilters(f({ dedupe: true })), false);
});

test("activos: un string en blanco no cuenta como filtro", () => {
  assert.equal(hasActivePipelineRunFilters(f({ serviceSlug: "   " })), false);
  assert.equal(hasActivePipelineRunFilters(f({ serviceSlug: "gotita" })), true);
});

// ─── Runner ───

let pass = 0;
let fail = 0;
for (const c of cases) {
  try {
    c.run();
    pass++;
    console.log(`  ok  ${c.name}`);
  } catch (err) {
    fail++;
    console.log(`  FAIL  ${c.name}`);
    console.log(`         ${err instanceof Error ? err.message : String(err)}`);
    if (err instanceof Error && err.stack) console.log(err.stack);
  }
}
console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
