import axios, { AxiosError } from "axios";
import { redirectToLogin } from "@core/utils/utilsAuth";
import { getAccessToken } from "../auth/token";
import { MCP_API_BASE } from "../lib/config";
import type {
  BuildRequest,
  ListServiceBuildsResponse,
  PostServiceBuildBody,
  PostServiceBuildResponse,
} from "./types";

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
      // utilsAuth.redirectToLogin limpia localStorage y navega al login front
      // con motive=PIRED. El login front decide si mostrar sso_error / reintentar.
      redirectToLogin("PIRED");
    }
    return Promise.reject(err);
  },
);

// ---- Wrappers de build+push a registry (directives #2083 + #2085) ----

/** Dispara un build+push del backend `serviceSlug` desde el MCP. `git_ref`
 *  default `"latest"` server-side. Respuesta 202 con el id del BuildRequest
 *  creado para polling con `getServiceBuild`. NO idempotente — el consumidor
 *  debe usar `retry: false` en la mutation. */
export async function postServiceBuild(
  serviceSlug: string,
  body?: PostServiceBuildBody,
): Promise<PostServiceBuildResponse> {
  const res = await mcp.post<PostServiceBuildResponse>(
    `/api/management/services/${serviceSlug}/build`,
    body ?? {},
  );
  return res.data;
}

/** Poll del estado puntual de UN BuildRequest. `result` puede estar ausente
 *  durante `pending` y algunos `running`. */
export async function getServiceBuild(
  serviceSlug: string,
  requestId: number,
): Promise<BuildRequest> {
  const res = await mcp.get<BuildRequest>(
    `/api/management/services/${serviceSlug}/build/${requestId}`,
  );
  return res.data;
}

/** Cross-backend: último build + histórico para cada service accesible
 *  (`read_full`). Wrapper `{items, count}` — el `count` es informativo,
 *  el consumidor usa `items`. */
export async function listServiceBuilds(): Promise<ListServiceBuildsResponse> {
  const res = await mcp.get<ListServiceBuildsResponse>(
    "/api/management/services/builds",
  );
  return res.data;
}
