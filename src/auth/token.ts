import { getSessionState } from "./session";

// Lector del access token para el resto del panel (interceptor axios, WS del
// chat, WS del bus de logs). En modo local el token es sintético y lo emite
// `session.ts`; esta indirección se mantiene porque los consumidores ya la
// usaban y así el día que vuelva un auth real sólo se toca este archivo.
export function getAccessToken(): string | null {
  return getSessionState().authTokens?.access_token ?? null;
}
