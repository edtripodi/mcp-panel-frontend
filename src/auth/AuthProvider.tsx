import { createContext, useContext, useEffect, useRef, useState } from "react";
import {
  AuthTokens, clearTokens, getAccessToken, redeemSso, redirectToLogin,
  saveTokens,
} from "./authClient";

interface AuthState {
  status: "checking" | "authenticated" | "error";
  accessToken: string | null;
  errorDetail?: string;
}

const AuthContext = createContext<AuthState>({
  status: "checking", accessToken: null,
});

export function useAuth() { return useContext(AuthContext); }

/** Maneja el flow:
 *  1. Si la URL tiene ?temp_code=X&ticket_id=Y, redime contra el auth y
 *     persiste el access_token.
 *  2. Si hay token guardado, asume autenticado (request real validará).
 *  3. Si no hay nada, redirige a login del auth server.
 *
 *  Si el redeem FALLA, muestra una pantalla de error en vez de re-redirigir
 *  automáticamente al login (eso causaba loop infinito cuando el endpoint
 *  estaba mal configurado).
 *
 *  Usa useRef para garantizar que el redeem corre UNA sola vez por mount —
 *  el StrictMode dispara los effects en duplicado, y un temp_code es
 *  one-time use, así que el segundo call falla con 401 y nos manda al loop.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    status: "checking", accessToken: null,
  });
  const ranOnce = useRef(false);

  useEffect(() => {
    if (ranOnce.current) return;
    ranOnce.current = true;

    const url = new URL(window.location.href);
    const tempCode = url.searchParams.get("temp_code");
    const ticketId = url.searchParams.get("ticket_id");
    const previusDsid = url.searchParams.get("previus_dsid");
    const ssoError = url.searchParams.get("sso_error");

    // Helper para limpiar query params del flow después de procesarlos.
    const cleanUrl = () => {
      ["temp_code", "ticket_id", "previus_dsid", "sso_error", "sso"]
        .forEach((k) => url.searchParams.delete(k));
      window.history.replaceState({}, "", url.pathname + url.search);
    };

    if (tempCode && ticketId) {
      console.log("[auth] Redimiendo SSO ticket_id=%s temp_code=%s",
                  ticketId, tempCode.slice(0, 8) + "...");
      redeemSso({ ticketId, tempCode, previusDsid })
        .then((tokens: AuthTokens) => {
          console.log("[auth] Redeem OK, persistiendo tokens.");
          saveTokens(tokens);
          cleanUrl();
          setState({
            status: "authenticated", accessToken: tokens.access_token,
          });
        })
        .catch((err) => {
          console.error("[auth] Redeem falló:", err);
          const detail = err?.response?.data
            ? JSON.stringify(err.response.data)
            : (err?.message || String(err));
          // NO auto-redirigir — eso disparaba un loop. Mostrar pantalla
          // con detalle y dar al user un botón explícito.
          setState({
            status: "error",
            accessToken: null,
            errorDetail: `Status ${err?.response?.status ?? "?"}: ${detail}`,
          });
          // Limpiamos los params igual para que un refresh manual no
          // intente redimir el mismo (ya consumido) temp_code.
          cleanUrl();
        });
      return;
    }

    const existing = getAccessToken();
    if (existing) {
      setState({ status: "authenticated", accessToken: existing });
      return;
    }

    if (ssoError) clearTokens();
    redirectToLogin(!!ssoError);
  }, []);

  if (state.status === "checking") {
    return (
      <div className="flex items-center justify-center h-screen text-zinc-300">
        Inicializando sesión…
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className="flex flex-col items-center justify-center h-screen text-zinc-200 gap-4 px-6 max-w-2xl mx-auto">
        <h1 className="text-xl font-semibold text-red-400">
          No pude completar el login
        </h1>
        <pre className="bg-zinc-900 p-3 rounded text-xs whitespace-pre-wrap break-all w-full">
          {state.errorDetail || "(sin detalle)"}
        </pre>
        <p className="text-sm text-zinc-400">
          Mirá la consola del browser para más contexto. Si el error persiste,
          contactá a giuliano@.
        </p>
        <button
          onClick={() => {
            clearTokens();
            redirectToLogin(true);
          }}
          className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 rounded"
        >
          Reintentar login
        </button>
      </div>
    );
  }
  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}
