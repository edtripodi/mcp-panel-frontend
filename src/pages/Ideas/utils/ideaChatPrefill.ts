// Prefill del chat IA para el intake conversacional de una idea.
// El agente MCP tiene tool `create_idea` + skill `mcp-capture-idea`; el panel
// solo abre el ChatSidePanel con este prefill. El chat pregunta el FE, título,
// what, who_and_goal y procedencia — no necesitamos anclar campos desde el FE.

export function buildIdeaCapturePrefill(): string {
  return [
    "**Nueva idea para la pileta**",
    "",
    "Quiero registrar una idea. Guiame con la skill `mcp-capture-idea` y",
    "usá la tool `create_idea` cuando tengamos:",
    "",
    "- Frontend project que consume el cambio (`fe_project_slug`)",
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
