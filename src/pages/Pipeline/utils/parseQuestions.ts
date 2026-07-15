/** Pregunta detectada dentro del `questions_md` del designer/executor. `text`
 *  preserva el markdown original de la pregunta (heading/número/bullet + prosa
 *  hasta la próxima detectada). `id` es índice — sirve como key React estable
 *  mientras el array no muta. */
export interface ParsedQuestion {
  id: string;
  text: string;
}

/** Descompone `questions_md` en preguntas discretas cuando puede hacerlo con
 *  confianza. Devuelve `[]` (fallback) cuando la detección es incierta —
 *  el caller entonces cae a modo "un solo textarea".
 *
 *  Estrategia: prueba tres detectores en orden de especificidad (headings
 *  → listas numeradas → bullets) y se queda con el primero que encuentre
 *  ≥2 items. Ignora contenido dentro de fenced code (```…```) para que un
 *  bloque de código con líneas tipo `1.` no confunda el parser. */
export function parseDesignQuestions(
  md: string | null | undefined,
): ParsedQuestion[] {
  const text = md?.trim();
  if (!text) return [];

  const lines = text.split("\n");
  const inFence = computeFenceMask(lines);

  const detectors = [
    findHeadingStarts,
    findNumberedStarts,
    findBulletStarts,
  ];

  for (const detect of detectors) {
    const starts = detect(lines, inFence);
    if (starts.length >= 2) return sliceQuestions(lines, starts);
  }

  return [];
}

/** Devuelve un array booleano del mismo largo que `lines`: `true` cuando la
 *  línea vive dentro de un fenced code block (excluyendo las líneas de
 *  apertura/cierre de la fence, que quedan en `false`). */
function computeFenceMask(lines: string[]): boolean[] {
  const mask: boolean[] = [];
  let inside = false;
  for (const line of lines) {
    const isFence = /^\s*```/.test(line);
    if (isFence) {
      mask.push(false);
      inside = !inside;
    } else {
      mask.push(inside);
    }
  }
  return mask;
}

/** Palabras/símbolos que un heading DEBE contener para ser considerado
 *  pregunta. El worker (designer/executor) suele intercalar bloques de
 *  contexto (`## Estado actual`, `## Contexto`, `## Diseño propuesto hasta
 *  ahora`, `## <validator_key>`) con las preguntas reales — sin esta
 *  whitelist, el parser trataba cada heading como pregunta y renderizaba
 *  un textarea por bloque contextual. */
const QUESTION_HEADING_MARKERS = /pregunta|question|\?|¿/i;

function findHeadingStarts(lines: string[], mask: boolean[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (mask[i]) continue;
    const trimmed = lines[i].trimStart();
    const m = /^#{1,6}\s+(\S.*)$/.exec(trimmed);
    if (!m) continue;
    if (QUESTION_HEADING_MARKERS.test(m[1])) out.push(i);
  }
  return out;
}

function findNumberedStarts(lines: string[], mask: boolean[]): number[] {
  return matchLineStarts(lines, mask, /^\d+[.)]\s+\S/);
}

function findBulletStarts(lines: string[], mask: boolean[]): number[] {
  return matchLineStarts(lines, mask, /^[-*]\s+\S/);
}

function matchLineStarts(
  lines: string[],
  mask: boolean[],
  pattern: RegExp,
): number[] {
  const out: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (mask[i]) continue;
    if (pattern.test(lines[i].trimStart())) out.push(i);
  }
  return out;
}

function sliceQuestions(lines: string[], starts: number[]): ParsedQuestion[] {
  const out: ParsedQuestion[] = [];
  for (let k = 0; k < starts.length; k++) {
    const from = starts[k];
    const to = k + 1 < starts.length ? starts[k + 1] : lines.length;
    const text = lines.slice(from, to).join("\n").trim();
    if (text) out.push({ id: String(k), text });
  }
  return out;
}

/** Concatena las respuestas del usuario con las preguntas correspondientes en
 *  un único markdown apto para el `--resume` de la sesión claude. Preguntas
 *  con respuesta vacía se saltean (respuestas parciales son válidas: el
 *  worker las procesa igual y las que quedan pendientes se re-preguntan en la
 *  próxima ronda). */
export function composeStructuredAnswers(
  questions: ParsedQuestion[],
  answers: string[],
): string {
  const blocks: string[] = [];
  for (let i = 0; i < questions.length; i++) {
    const answer = answers[i]?.trim();
    if (!answer) continue;
    blocks.push(`${questions[i].text}\n\n**Respuesta:** ${answer}`);
  }
  return blocks.join("\n\n---\n\n");
}
