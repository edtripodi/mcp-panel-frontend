// Prefill del chat IA para el intake conversacional de una idea.
// El agente MCP tiene tool `create_idea` + skill `mcp-capture-idea`; el panel
// solo tiene que abrir el ChatSidePanel con este prefill (que ancla el
// fe_project elegido y guía al usuario a completar los campos duros).

export function buildIdeaCapturePrefill(feProjectSlug: string): string {
  return [
    `**Nueva idea para \`${feProjectSlug}\`**`,
    ``,
    `Quiero registrar una idea en la pileta. Guiame con la skill`,
    "`mcp-capture-idea` y usá la tool `create_idea` cuando tengamos:",
    "",
    "- Título",
    "- Qué (`what`)",
    "- Para quién y con qué objetivo (`who_and_goal`)",
    "- Procedencia: `client_ref` (referencia del cliente que lo pide) o",
    "  `demand` (URL/nota de la demanda)",
    "",
    "Opcionales que ayudan al triage: `pain_today`, `example`,",
    "`commercial_urgency`, `screen_hint`, `priority`.",
  ].join("\n");
}
