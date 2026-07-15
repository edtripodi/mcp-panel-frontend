import assert from "node:assert/strict";
import {
  composeStructuredAnswers,
  parseDesignQuestions,
} from "./parseQuestions";

type Case = { name: string; run: () => void };
const cases: Case[] = [];
const test = (name: string, run: () => void) => cases.push({ name, run });

// ─── Casos borde ───

test("input vacío o null → []", () => {
  assert.deepEqual(parseDesignQuestions(""), []);
  assert.deepEqual(parseDesignQuestions("   \n  "), []);
  assert.deepEqual(parseDesignQuestions(null), []);
  assert.deepEqual(parseDesignQuestions(undefined), []);
});

test("una sola pregunta (fallback silencioso)", () => {
  assert.deepEqual(parseDesignQuestions("## Pregunta única\ncontenido"), []);
  assert.deepEqual(parseDesignQuestions("1. sola pregunta"), []);
  assert.deepEqual(parseDesignQuestions("- sola pregunta"), []);
});

test("headings sin marcador de pregunta → [] (bloques de contexto)", () => {
  // Cuerpo típico del worker: contexto + una única sección de preguntas
  // (que sola queda por debajo del umbral ≥2 → fallback blob).
  const md = [
    "## Estado actual",
    "El branch tiene 3 commits pendientes de revisión.",
    "",
    "## Contexto",
    "El validador de diff rebotó por un rename no cubierto.",
  ].join("\n");
  assert.deepEqual(parseDesignQuestions(md), []);
});

test("mezcla contexto + preguntas → sólo preguntas cortadas", () => {
  const md = [
    "## Estado actual",
    "contexto que NO es pregunta",
    "",
    "## Pregunta 1: ¿va a sandbox?",
    "detalle",
    "",
    "## Pregunta 2: ¿backfill?",
    "detalle",
  ].join("\n");
  const out = parseDesignQuestions(md);
  assert.equal(out.length, 2);
  assert.match(out[0].text, /^## Pregunta 1/);
  assert.match(out[1].text, /^## Pregunta 2/);
});

test("headings con `¿…?` sin la palabra 'pregunta' también matchean", () => {
  const md = [
    "## ¿Se corre en sandbox o prod?",
    "detalle",
    "",
    "## ¿Backfill necesario?",
    "detalle",
  ].join("\n");
  const out = parseDesignQuestions(md);
  assert.equal(out.length, 2);
});

test("prosa suelta sin marcadores → []", () => {
  const md = "Necesito que me confirmes el criterio de idempotencia y también el TTL del cache.";
  assert.deepEqual(parseDesignQuestions(md), []);
});

// ─── Detectores ───

test("headings ≥2 con marcador de pregunta → parseados", () => {
  const md = [
    "## Pregunta uno",
    "cuerpo A",
    "",
    "## Pregunta dos",
    "cuerpo B",
    "",
    "## Pregunta tres",
    "cuerpo C",
  ].join("\n");
  const out = parseDesignQuestions(md);
  assert.equal(out.length, 3);
  assert.match(out[0].text, /^## Pregunta uno/);
  assert.match(out[1].text, /^## Pregunta dos/);
  assert.match(out[2].text, /^## Pregunta tres/);
});

test("lista numerada ≥2 → parseados", () => {
  const md = "1. primera\n2. segunda\n3. tercera";
  const out = parseDesignQuestions(md);
  assert.equal(out.length, 3);
  assert.equal(out[0].text, "1. primera");
  assert.equal(out[2].text, "3. tercera");
});

test("lista numerada con `)` también matchea", () => {
  const md = "1) uno\n2) dos";
  assert.equal(parseDesignQuestions(md).length, 2);
});

test("bullets ≥2 → parseados", () => {
  const md = "- primera\n- segunda\n* tercera";
  const out = parseDesignQuestions(md);
  assert.equal(out.length, 3);
});

test("prioridad: headings ganan sobre listas si ambos hay", () => {
  const md = [
    "## Pregunta Q1",
    "cuerpo con:",
    "- item A",
    "- item B",
    "",
    "## Pregunta Q2",
    "cuerpo con:",
    "- item C",
    "- item D",
  ].join("\n");
  const out = parseDesignQuestions(md);
  assert.equal(out.length, 2, "debe partir por headings, no por bullets");
  assert.match(out[0].text, /^## Pregunta Q1/);
  assert.match(out[1].text, /^## Pregunta Q2/);
  assert.match(out[0].text, /- item A/);
});

test("prioridad: numeradas ganan sobre bullets si no hay headings", () => {
  const md = [
    "1. Q uno",
    "   - detalle uno-a",
    "   - detalle uno-b",
    "2. Q dos",
    "   - detalle dos-a",
    "   - detalle dos-b",
  ].join("\n");
  const out = parseDesignQuestions(md);
  assert.equal(out.length, 2, "debe partir por numeradas, no por bullets");
});

// ─── Fenced code ───

test("líneas tipo `1.` dentro de fenced code se ignoran", () => {
  const md = [
    "Contexto general del cambio.",
    "",
    "```",
    "1. primera línea del código",
    "2. segunda línea del código",
    "3. tercera línea del código",
    "```",
    "",
    "prosa final.",
  ].join("\n");
  assert.deepEqual(parseDesignQuestions(md), []);
});

test("preguntas afuera + código con numerado adentro", () => {
  const md = [
    "1. ¿Se corre en sandbox o prod?",
    "",
    "```js",
    "1. foo",
    "2. bar",
    "```",
    "",
    "2. ¿Backfill necesario?",
  ].join("\n");
  const out = parseDesignQuestions(md);
  assert.equal(out.length, 2, "solo 2 preguntas reales, las del bloque no cuentan");
  assert.match(out[0].text, /sandbox o prod/);
  assert.match(out[1].text, /Backfill/);
});

test("fence con lenguaje (```ts) también se detecta", () => {
  const md = [
    "```typescript",
    "1. uno",
    "2. dos",
    "```",
  ].join("\n");
  assert.deepEqual(parseDesignQuestions(md), []);
});

// ─── Composición ───

test("composeStructuredAnswers concatena preguntas + respuestas", () => {
  const questions = parseDesignQuestions("1. primera\n2. segunda");
  const out = composeStructuredAnswers(questions, ["si, en sandbox", "no hace falta"]);
  assert.match(out, /1\. primera/);
  assert.match(out, /\*\*Respuesta:\*\* si, en sandbox/);
  assert.match(out, /2\. segunda/);
  assert.match(out, /\*\*Respuesta:\*\* no hace falta/);
  assert.match(out, /---/);
});

test("composeStructuredAnswers saltea respuestas vacías", () => {
  const questions = parseDesignQuestions("1. primera\n2. segunda\n3. tercera");
  const out = composeStructuredAnswers(questions, ["r1", "", "r3"]);
  assert.match(out, /r1/);
  assert.match(out, /r3/);
  assert.doesNotMatch(out, /2\. segunda/, "la pregunta 2 no aparece cuando su respuesta está vacía");
});

test("composeStructuredAnswers con todas vacías → string vacío", () => {
  const questions = parseDesignQuestions("1. a\n2. b");
  assert.equal(composeStructuredAnswers(questions, ["", ""]), "");
  assert.equal(composeStructuredAnswers(questions, []), "");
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
  }
}
console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
