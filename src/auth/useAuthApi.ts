import { useMemo } from "react";
import createAuthService from "@auth/service/authService";
import { useLogin } from "@auth/context/LoginProvider";

// El `useAuthService` del submódulo asume `AuthProvider` grande (empresa/
// sucursal) + `useAlert` — ninguno existe en este panel por diseño. Este
// adapter reconstruye la instancia con lo que sí tenemos: Bearer del
// LoginProvider, headers de empresa/sucursal vacíos, y onErrorGlobal
// no-op (errores se muestran inline con ApiErrorMessage).
export function useAuthApi() {
  const { authTokens } = useLogin();
  const access = authTokens?.access_token ?? "";

  return useMemo(
    () =>
      createAuthService(
        {
          Authorization: access ? `Bearer ${access}` : "",
          empresa: "",
          sucursal: "",
        },
        null,
      ),
    [access],
  );
}

export type AuthApi = ReturnType<typeof useAuthApi>;
