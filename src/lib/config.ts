// URLs del ecosistema.
// - AUTH_BASE: vacío = mismo origin. El nginx público proxy
//   /api/authentication/* al auth backend (sbx-auth.boxito.com.ar) sin CORS.
// - AUTH_LOGIN_URL: pantalla HTML del login. Vive en sbx-AUTHAPP (frontend).
//   sbx-auth (sin "app") es la API; sbx-authapp es la UI. NO confundir.
// - MCP_API_BASE: vacío = mismo origin (nginx proxy /api/management/* al MCP).
export const AUTH_BASE = "";
export const AUTH_LOGIN_URL = "https://sbx-authapp.boxito.com.ar/login";
export const MCP_API_BASE = "";

export const STORAGE_KEY = "mcp_admin_access_token";
export const REFRESH_KEY = "mcp_admin_refresh_token";
