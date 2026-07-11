/** Preview de body markdown: primera línea sin formato + truncado a N chars.
 *  Útil para listar notas sin renderizar markdown completo en cada fila. */
export function formatNoteBodyPreview(body_md: string, maxChars = 120): string {
  if (!body_md) return "";
  // Tomamos la primera línea no vacía y limpiamos markdown trivial.
  const firstLine = body_md
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l.length > 0) ?? "";
  return cleanAndTruncate(firstLine, maxChars);
}

/** Concatena la línea 2+ del body (todo lo que sigue a la primera línea no
 *  vacía) para la fila secundaria de la card compacta. Devuelve "" si el body
 *  es de una sola línea. */
export function formatNoteBodyRest(body_md: string, maxChars = 160): string {
  if (!body_md) return "";
  const lines = body_md.split("\n").map((l) => l.trim());
  const firstIdx = lines.findIndex((l) => l.length > 0);
  if (firstIdx < 0) return "";
  const rest = lines
    .slice(firstIdx + 1)
    .filter((l) => l.length > 0)
    .join(" ");
  if (!rest) return "";
  return cleanAndTruncate(rest, maxChars);
}

function cleanAndTruncate(raw: string, maxChars: number): string {
  const cleaned = raw
    .replace(/^#+\s*/, "")       // headings
    .replace(/`+/g, "")           // backticks
    .replace(/^\*+\s*/, "")       // bullet
    .replace(/^\d+\.\s*/, "");    // numbered
  if (cleaned.length <= maxChars) return cleaned;
  return cleaned.slice(0, maxChars).trimEnd() + "…";
}
