/** Preview de body markdown: primera línea sin formato + truncado a N chars.
 *  Útil para listar notas sin renderizar markdown completo en cada fila. */
export function formatNoteBodyPreview(body_md: string, maxChars = 120): string {
  if (!body_md) return "";
  // Tomamos la primera línea no vacía y limpiamos markdown trivial.
  const firstLine = body_md
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l.length > 0) ?? "";
  const cleaned = firstLine
    .replace(/^#+\s*/, "")       // headings
    .replace(/`+/g, "")           // backticks
    .replace(/^\*+\s*/, "")       // bullet
    .replace(/^\d+\.\s*/, "");    // numbered
  if (cleaned.length <= maxChars) return cleaned;
  return cleaned.slice(0, maxChars).trimEnd() + "…";
}
