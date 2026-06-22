// Helpers para serializar args de una MCP tool al formato Python que Claude
// Code reconoce al pegarse en su prompt. Usamos el prefijo
// `mcp__context__<tool>` para que el cliente lo route al MCP server correcto.

function formatString(s: string): string {
  // Multi-línea → triple-quoted (más legible al pegar). Single-line → JSON.
  if (s.includes("\n")) {
    const escaped = s
      .replace(/\\/g, "\\\\")
      .replace(/"""/g, '\\"\\"\\"');
    return `"""${escaped}"""`;
  }
  return JSON.stringify(s);
}

function formatValue(v: unknown): string {
  if (v === null) return "None";
  if (typeof v === "boolean") return v ? "True" : "False";
  if (typeof v === "string") return formatString(v);
  if (typeof v === "number") return String(v);
  if (Array.isArray(v)) {
    return "[" + v.map(formatValue).join(", ") + "]";
  }
  return JSON.stringify(v);
}

/** Args inválidos (`undefined`, `""`, `null` salvo que sea explícito) se
 *  filtran — el call queda compacto. Pasá `null` literal si querés que
 *  aparezca como `None`. */
export function formatToolCall(
  toolName: string,
  args: Record<string, unknown>,
): string {
  const entries = Object.entries(args).filter(([, v]) =>
    v !== undefined && v !== "",
  );
  if (entries.length === 0) return `mcp__context__${toolName}()`;
  const formatted = entries
    .map(([k, v]) => `  ${k}=${formatValue(v)}`)
    .join(",\n");
  return `mcp__context__${toolName}(\n${formatted},\n)`;
}
