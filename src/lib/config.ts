// URLs del ecosistema.
//
// Las bases de auth (auth server + login front) se inyectan por Vite en
// build-time desde `.env` (VITE_PATH_API_AUTH / VITE_PATH_FRONT_LOGIN) y
// quedan visibles como `process.env.PATH_API_AUTH` /
// `process.env.PATH_FRONT_LOGIN` dentro de `@auth` y `@core/utils/utilsAuth`.
//
// Este módulo mantiene solo la config específica del panel (management REST
// + WS del chat IA). El acceso al access token vive en `src/auth/token.ts`.
//
// - MCP_API_BASE: vacío = mismo origin (nginx proxy /api/management/* al MCP).
// - CHAT_WS_URL: WSS del supervisor del chat IA. Vacío = derivar del origin
//   actual (`wss://<panel-host>/ws/chat`) — depende del `location /ws/chat`
//   en nginx público. En desarrollo se puede overridear con
//   `VITE_CHAT_WS_URL=ws://localhost:8770/ws/chat` para hitear el supervisor
//   directo sin proxy.
export const MCP_API_BASE = "";

export const CHAT_WS_URL: string = (() => {
  const override = import.meta.env.VITE_CHAT_WS_URL as string | undefined;
  if (override && override.length > 0) return override;
  if (typeof window === "undefined") return "";
  const proto = window.location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${window.location.host}/ws/chat`;
})();
