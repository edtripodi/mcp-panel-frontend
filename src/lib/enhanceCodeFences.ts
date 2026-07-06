/** Heurística conservadora para markdown emitido por agentes (design_md /
 *  questions_md del designer/executor) que suele traer **código sin fencear**
 *  (Python/JSON/TS flush-left), lo que MarkdownView renderiza como prosa.
 *
 *  Esta función envuelve en fences ```` ``` ```` los bloques de código que
 *  detecta por **señales fuertes de inicio** (import/from/class/def/@decorador/
 *  `{` de JSON/keywords TS), y marca como inline-code las líneas que son
 *  exactamente un `METHOD /path`. Es deliberadamente conservadora:
 *  - Nunca toca contenido ya dentro de un fence (``` o ~~~).
 *  - Solo arranca un bloque en señales que la prosa (española) casi nunca
 *    produce a comienzo de línea.
 *  - Requiere ≥2 líneas no vacías para fencear (evita falsos positivos).
 *
 *  No pretende cubrir el 100%: prioriza cero-daño sobre la prosa por sobre
 *  capturar cada snippet. El fix de raíz es que el worker emita markdown
 *  fenceado. */

const FENCE_RE = /^(```|~~~)/;
// Línea que es exactamente un endpoint HTTP → la marcamos inline-code.
const HTTP_LINE_RE = /^(GET|POST|PUT|PATCH|DELETE)\s+\/[^\s`]+\s*$/;

/** Devuelve el lenguaje del fence si `line` abre un bloque de código, o null. */
function codeStartLang(line: string): "python" | "json" | "ts" | null {
  if (
    /^(from\s+[\w.]+\s+import\b|import\s+[\w.]+|class\s+\w+|def\s+\w+|async\s+def\s+\w+|@[\w.]+)/
      .test(line)
  ) {
    return "python";
  }
  if (/^\{\s*$/.test(line) || /^\{\s*"[\w-]+"\s*:/.test(line)) return "json";
  if (
    /^(export\s|const\s+\w|let\s+\w|var\s+\w|function\s+\w|interface\s+\w|type\s+\w+\s*=)/
      .test(line)
  ) {
    return "ts";
  }
  return null;
}

/** ¿`line` continúa un bloque de código ya iniciado? Indentación, cierres,
 *  keywords de control, keys JSON, asignaciones o líneas que terminan en un
 *  símbolo de código. */
function isCodeContinuation(line: string): boolean {
  if (/^\s+\S/.test(line)) return true; // indentada
  const t = line.trim();
  if (/^[}\])]/.test(t)) return true; // cierre de bloque
  if (
    /^(return|raise|if|elif|else|for|while|with|try|except|finally|yield|await|pass|break|continue|@)\b/
      .test(t)
  ) {
    return true;
  }
  if (/^"[\w-]+"\s*:/.test(t)) return true; // key JSON
  if (/^\w[\w.]*\s*=\s*\S/.test(t)) return true; // asignación
  if (/[{}();:=]\s*,?$/.test(line)) return true; // termina en símbolo de código
  return false;
}

export function enhanceCodeFences(md: string): string {
  if (!md || md.indexOf("\n") === -1) return md;
  const lines = md.split("\n");
  const n = lines.length;
  const out: string[] = [];
  let i = 0;
  let inFence = false;

  while (i < n) {
    const line = lines[i];
    const trimmed = line.trim();

    // Respetar fences existentes: copiar verbatim hasta que cierre.
    if (FENCE_RE.test(trimmed)) {
      inFence = !inFence;
      out.push(line);
      i++;
      continue;
    }
    if (inFence) {
      out.push(line);
      i++;
      continue;
    }

    const lang = codeStartLang(line);
    if (lang) {
      // Extender el bloque hasta prosa / doble salto / fence.
      let j = i + 1;
      let pendingBlank = 0;
      while (j < n) {
        const lj = lines[j];
        if (FENCE_RE.test(lj.trim())) break;
        if (lj.trim() === "") {
          pendingBlank++;
          if (pendingBlank >= 2) break; // corte de párrafo
          j++;
          continue;
        }
        if (isCodeContinuation(lj)) {
          pendingBlank = 0;
          j++;
          continue;
        }
        break; // prosa o estructura markdown
      }
      // Recortar blancos finales del bloque.
      let end = j;
      while (end > i && lines[end - 1].trim() === "") end--;
      const block = lines.slice(i, end);
      const nonBlank = block.filter((l) => l.trim() !== "").length;
      if (nonBlank >= 2) {
        out.push("```" + (lang === "ts" ? "" : lang));
        out.push(...block);
        out.push("```");
        for (let b = end; b < j; b++) out.push(lines[b]); // re-emitir blancos
        i = j;
        continue;
      }
      // No calificó como bloque: emitir la línea sola.
      out.push(line);
      i++;
      continue;
    }

    // Línea que es exactamente un endpoint HTTP → inline-code.
    if (HTTP_LINE_RE.test(trimmed)) {
      const indent = line.slice(0, line.length - line.trimStart().length);
      out.push(`${indent}\`${trimmed}\``);
      i++;
      continue;
    }

    out.push(line);
    i++;
  }

  return out.join("\n");
}
