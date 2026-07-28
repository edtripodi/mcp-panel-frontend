import { useEffect, useSyncExternalStore } from "react";
import {
  bootstrapSession,
  getSessionState,
  login,
  logout,
  subscribeSession,
  type AuthTokens,
  type LoginStatus,
} from "./session";

// Provider local que reemplaza a `@auth/context/LoginProvider`.
//
// Mantiene la MISMA superficie que consumía el panel (`status`, `isError`,
// `authTokens`) para no tocar `RequireAuth` ni `useAuthApi` más de lo
// necesario. La diferencia es que acá no hay canje SSO: el bootstrap resuelve
// en el primer effect contra el store local.
//
// No hace falta Context: el estado vive en el store de `session.ts` y el hook
// lo lee con `useSyncExternalStore`. El componente `LoginProvider` queda sólo
// para disparar el bootstrap una vez y para conservar la forma del árbol en
// `App.tsx`.

export interface LoginContextValue {
  status: LoginStatus;
  isError: boolean;
  authTokens: AuthTokens | null;
  login: () => void;
  logout: () => void;
}

export function useLogin(): LoginContextValue {
  const state = useSyncExternalStore(subscribeSession, getSessionState);
  return {
    status: state.status,
    isError: state.isError,
    authTokens: state.authTokens,
    login,
    logout,
  };
}

export function LoginProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    bootstrapSession();
  }, []);

  return <>{children}</>;
}
