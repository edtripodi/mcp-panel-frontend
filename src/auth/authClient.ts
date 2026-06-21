import axios from "axios";
import { AUTH_BASE, AUTH_LOGIN_URL, REFRESH_KEY, STORAGE_KEY } from "../lib/config";

// Cliente axios SIN auth header (para los flows del propio auth server).
// `baseURL` puede ser "" (mismo origin via nginx) o el host completo.
const authAxios = axios.create({
  baseURL: AUTH_BASE || undefined,
  timeout: 10000,
});

export interface AuthTokens {
  access_token: string;
  refresh?: string; // el auth devuelve "refresh" (sin "_token")
}

/** Canjea un par (ticket_id, temp_code) por un (access_token, refresh).
 *
 * El authapp redirige al panel con AMBOS query params:
 *   `?temp_code=X&ticket_id=Y[&previus_dsid=N]`.
 * El endpoint real es `/api/authentication/auth/sso/redeem/` (NO el viejo
 * `/login/exchange_code/`, que ya no existe). */
export async function redeemSso(args: {
  ticketId: string;
  tempCode: string;
  previusDsid?: string | null;
}): Promise<AuthTokens> {
  const body: Record<string, unknown> = {
    ticket_id: args.ticketId,
    temp_code: args.tempCode,
  };
  if (args.previusDsid) body.previous_dsid = Number(args.previusDsid);
  const r = await authAxios.post<AuthTokens>(
    "/api/authentication/auth/sso/redeem/",
    body,
  );
  return r.data;
}

/** Refresh: cuando el access se vence pero el refresh es válido. */
export async function refreshAccessToken(refresh: string): Promise<AuthTokens> {
  const r = await authAxios.post<AuthTokens>(
    "/api/authentication/auth/sso/refresh/",
    { refresh },
  );
  return r.data;
}

/** Persistencia local. Conscientemente en localStorage (no cookie) — el panel
 *  no es cross-origin con el MCP, no necesita Set-Cookie. */
export function saveTokens(tokens: AuthTokens) {
  localStorage.setItem(STORAGE_KEY, tokens.access_token);
  if (tokens.refresh) localStorage.setItem(REFRESH_KEY, tokens.refresh);
}
export function getAccessToken(): string | null {
  return localStorage.getItem(STORAGE_KEY);
}
export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_KEY);
}
export function clearTokens() {
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

/** Redirige al user al login del auth server con redirect-back a este panel.
 *  `ssoError=true` cuando viene de un 401 (UI puede mostrar un banner). */
export function redirectToLogin(ssoError = false) {
  const here = `${window.location.origin}${window.location.pathname}`;
  const params = new URLSearchParams({ redirect: here });
  if (ssoError) params.set("sso_error", "true");
  window.location.href = `${AUTH_LOGIN_URL}?${params.toString()}`;
}
