import { useMemo } from "react";
import { createMockAuthService, type MockAuthService } from "./mockAuthService";

// Antes este hook reconstruía el `authService` del submódulo con los headers
// del LoginProvider. Ahora devuelve el servicio local en memoria: no hay
// backend de auth al que pegarle, así que tampoco hay headers que armar.
//
// Se mantiene como hook (y no como singleton importado directo) para no tocar
// los consumidores de `/profile`, que ya lo llaman así.
export function useAuthApi(): MockAuthService {
  return useMemo(() => createMockAuthService(), []);
}

export type AuthApi = MockAuthService;
