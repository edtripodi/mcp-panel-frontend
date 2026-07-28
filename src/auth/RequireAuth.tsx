import { Button } from "@heroui/button";
import { LogIn } from "lucide-react";
import { useLogin } from "./LoginProvider";

// Guard: bloquea el árbol hasta que la sesión local resuelva.
//
// En el panel original, `unauthenticated` disparaba un redirect al front del
// login SSO. Acá no hay adónde redirigir — el panel corre 100% local — así
// que el estado se resuelve dentro de la misma SPA con una pantalla de
// re-entrada. El botón vuelve a mintear la sesión mock al instante.
//
// El panel sigue siendo 100% autenticado: no hay rutas públicas, así que un
// único guard raíz alcanza.
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { status, login } = useLogin();

  if (status === "loading") {
    return (
      <div className="flex items-center justify-center h-screen text-default-500">
        Inicializando sesión…
      </div>
    );
  }

  if (status === "unauthenticated") {
    return (
      <div className="flex flex-col items-center justify-center h-screen gap-4 px-6 text-center">
        <div className="flex flex-col gap-1">
          <h1 className="text-lg font-semibold text-foreground">
            Sesión cerrada
          </h1>
          <p className="text-sm text-default-500 max-w-md">
            Este panel corre en modo local con datos de prueba. No hay servidor
            de autenticación: volvé a entrar para retomar la sesión mock.
          </p>
        </div>
        <Button color="primary" startContent={<LogIn size={16} />} onPress={login}>
          Volver a entrar
        </Button>
      </div>
    );
  }

  return <>{children}</>;
}
