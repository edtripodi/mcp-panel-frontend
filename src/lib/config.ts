// URLs del ecosistema.
// - AUTH_BASE: vacío = mismo origin. El nginx público proxy
//   /api/authentication/* al auth backend (sbx-auth.boxito.com.ar) sin CORS.
// - AUTH_LOGIN_URL: pantalla HTML del login. Vive en sbx-AUTHAPP (frontend).
//   sbx-auth (sin "app") es la API; sbx-authapp es la UI. NO confundir.
// - MCP_API_BASE: vacío = mismo origin (nginx proxy /api/management/* al MCP).
// - CHAT_WS_URL: WSS del supervisor del chat IA. Vacío = derivar del origin
//   actual (`wss://<panel-host>/ws/chat`) — depende del `location /ws/chat`
//   en nginx público. En desarrollo se puede overridear con
//   `VITE_CHAT_WS_URL=ws://localhost:8770/ws/chat` para hitear el supervisor
//   directo sin proxy.
export const AUTH_BASE = "";
export const AUTH_LOGIN_URL = "https://sbx-authapp.boxito.com.ar/login";
export const MCP_API_BASE = "";

export const CHAT_WS_URL: string = (() => {
  const override = import.meta.env.VITE_CHAT_WS_URL as string | undefined;
  if (override && override.length > 0) return override;
  if (typeof window === "undefined") return "";
  const proto = window.location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${window.location.host}/ws/chat`;
})();

export const STORAGE_KEY = "mcp_admin_access_token";
export const REFRESH_KEY = "mcp_admin_refresh_token";
