// Sesión local del panel en modo MOCK.
//
// Reemplaza al submódulo `serviceAuth` (LoginProvider + authService) y a
// `@core/utils/utilsAuth` (logout / redirectToLogin). No hay SSO, no hay
// canje de ticket, no hay red: la "sesión" es un token sintético en
// localStorage que existe para que el resto del panel (interceptor axios,
// handshake de los WS mock) siga leyendo el mismo contrato de antes.
//
// Es un store externo module-level, no un Context, por dos razones:
//  - `logout()` se importa como función suelta desde `Layout` y
//    `WorkspaceContext` (antes venía de `@core`), así que no puede depender
//    de estar dentro de un provider.
//  - El `LoginProvider` local lo lee con `useSyncExternalStore`, que es el
//    mismo patrón que ya usan `chatWs` / `logsWs`.

const TOKEN_KEY = "authTokens";

/** Espeja el blob que persistía el submódulo, para que `getAccessToken()` y
 *  cualquier consumidor viejo del contrato sigan funcionando igual. */
export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  /** Epoch en segundos, como lo emitía el auth server. */
  exp: number;
}

export type LoginStatus = "loading" | "authenticated" | "unauthenticated";

/** Dev que "inicia sesión" en modo mock. Es el mismo `dev_id` que el store
 *  de datos usa como caller (`CURRENT_DEV_ID`), así que lo que el panel
 *  muestra como "mío" es consistente con lo que devuelve la API mock. */
export const MOCK_SESSION_USER = {
  id: 1,
  name: "Dev Local",
  email: "dev.local@example.test",
  username: "dev.local",
  is_admin: true,
} as const;

const SESSION_TTL_SEC = 8 * 60 * 60;

function mintTokens(): AuthTokens {
  return {
    access_token: `mock.${btoa(MOCK_SESSION_USER.email)}.local`,
    refresh_token: "mock.refresh.local",
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SEC,
  };
}

function readStored(): AuthTokens | null {
  try {
    const raw = localStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthTokens> | null;
    if (!parsed?.access_token) return null;
    return parsed as AuthTokens;
  } catch {
    return null;
  }
}

function writeStored(tokens: AuthTokens | null): void {
  try {
    if (tokens) localStorage.setItem(TOKEN_KEY, JSON.stringify(tokens));
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* modo privado / storage bloqueado: la sesión vive sólo en memoria */
  }
}

// ---- Store ---------------------------------------------------------------

export interface SessionState {
  status: LoginStatus;
  authTokens: AuthTokens | null;
  /** Espeja el `isError` del provider del submódulo: en local nunca falla
   *  el bootstrap, así que queda fijo en false. */
  isError: boolean;
}

let state: SessionState = Object.freeze({
  status: "loading",
  authTokens: null,
  isError: false,
});

const listeners = new Set<() => void>();

function setState(next: SessionState): void {
  state = Object.freeze(next);
  for (const l of listeners) l();
}

export function getSessionState(): SessionState {
  return state;
}

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Bootstrap del arranque: adopta la sesión persistida o mintea una nueva.
 *  Idempotente — llamarlo dos veces (o con StrictMode) no rompe nada. */
export function bootstrapSession(): void {
  if (state.status === "authenticated") return;
  const existing = readStored();
  const tokens = existing ?? mintTokens();
  if (!existing) writeStored(tokens);
  setState({ status: "authenticated", authTokens: tokens, isError: false });
}

/** "Login" del modo mock: no valida nada, sólo mintea una sesión nueva. */
export function login(): void {
  const tokens = mintTokens();
  writeStored(tokens);
  setState({ status: "authenticated", authTokens: tokens, isError: false });
}

/** Cierra la sesión local. Sin redirect externo: el guard renderiza una
 *  pantalla de re-entrada dentro de la misma SPA. */
export function logout(): void {
  writeStored(null);
  setState({ status: "unauthenticated", authTokens: null, isError: false });
}

/** Sustituto de `redirectToLogin` de `@core`. El panel corre 100% local: no
 *  hay front de login al que navegar, así que degrada a cerrar sesión y
 *  dejar que `RequireAuth` muestre la pantalla de re-entrada. El `motive` se
 *  conserva en la firma para no tocar los call sites. */
export function redirectToLogin(motive?: string): void {
  if (motive) console.info(`[auth-mock] sesión cerrada (motivo: ${motive})`);
  logout();
}
