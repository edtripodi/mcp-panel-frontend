import axios, { AxiosError } from "axios";
import { clearTokens, getAccessToken, redirectToLogin } from "../auth/authClient";
import { MCP_API_BASE } from "../lib/config";

export const mcp = axios.create({
  baseURL: MCP_API_BASE,
  timeout: 15000,
});

// Inyectar bearer en cada request.
mcp.interceptors.request.use((config) => {
  const tok = getAccessToken();
  if (tok) {
    config.headers = config.headers ?? {};
    config.headers["Authorization"] = `Bearer ${tok}`;
  }
  return config;
});

// 401 / 403 dev_not_enabled → manejo distinto:
//  - 401: token vencido o inválido → re-login.
//  - 403 dev_not_enabled: dev autenticado pero pendiente de aprobación admin.
//    Por ahora también re-login (en otra cuenta admin); idealmente UI muestra
//    pantalla "tu cuenta está pendiente, contactá a giuliano@".
mcp.interceptors.response.use(
  (r) => r,
  (err: AxiosError) => {
    if (err.response?.status === 401) {
      clearTokens();
      redirectToLogin(true);
    }
    return Promise.reject(err);
  },
);
