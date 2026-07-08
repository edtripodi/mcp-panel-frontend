import { useEffect } from "react";
import { useLogin } from "@auth/context/LoginProvider";
import { redirectToLogin } from "@core/utils/utilsAuth";

// Guard: bloquea el árbol hasta que LoginProvider defina status. Al primer
// SET_UNAUTHENTICATED redirige al login front (con motive="PIRED" si el
// canje SSO falló, sin motive si es un boot limpio sin sesión).
//
// El panel es 100% autenticado — no hay rutas públicas — así que un único
// guard raíz alcanza. Si mañana hay algo público, se factoriza a nivel de
// <Route>.
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { status, isError } = useLogin();

  useEffect(() => {
    if (status === "unauthenticated") {
      redirectToLogin(isError ? "PIRED" : undefined);
    }
  }, [status, isError]);

  if (status === "loading" || status === "unauthenticated") {
    return (
      <div className="flex items-center justify-center h-screen text-default-500">
        Inicializando sesión…
      </div>
    );
  }

  return <>{children}</>;
}
