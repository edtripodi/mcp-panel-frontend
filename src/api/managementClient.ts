import axios, { AxiosError } from "axios";
import { redirectToLogin } from "../auth/session";
import { getAccessToken } from "../auth/token";
import { MCP_API_BASE } from "../lib/config";
import { getMockAdapter } from "../mocks";
import type {
  BuildRequest,
  GetBeDeployDetail,
  ListBeDeploysResponse,
  ListServiceBuildsResponse,
  PostBeDeployBody,
  PostBeDeployResponse,
  PostRegistryMountBody,
  PostRegistryMountResponse,
  PostServiceBuildBody,
  PostServiceBuildResponse,
  RegistryToken,
  RegistryTokenMintResponse,
} from "./types";

// El `adapter` reemplaza el transporte XHR por el router en memoria de
// `src/mocks/`: el pipeline de axios (interceptors, transforms, cancelación)
// sigue corriendo igual, pero ninguna request sale a la red. Para volver a un
// backend real alcanza con sacar esta línea y restaurar `MCP_API_BASE`.
export const mcp = axios.create({
  baseURL: MCP_API_BASE,
  timeout: 15000,
  adapter: getMockAdapter(),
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

// ---- Wrappers de BE deploys a producción (directive #2091) -----------

/** Historial LOCAL de promociones a producción por backend accesible
 *  (`read_full`): última + historial completo. NO refleja "qué corre ahora"
 *  (es historial de órdenes dadas desde el MCP). Status transiciona por
 *  webhook `/api/deploy/events` (principal) o reconciliación perezosa
 *  on-read (fallback). `last_event_id` no-null = confirmado por webhook. */
export async function listBeDeploys(): Promise<ListBeDeploysResponse> {
  const res = await mcp.get<ListBeDeploysResponse>(
    "/api/management/services/deploys",
  );
  return res.data;
}

/** Dispara un deploy a producción del backend `slug` con la `version` dada
 *  (viene de `BuildResult.version` de un build previo). Mismo endpoint para
 *  rollback (mandar una version vieja). Gate: capability `promote_prod`
 *  scoped a `service:<slug>` — NO scoped a FP (diferente de Prod/FE).
 *  Nadie la tiene por default: pedir grant explícito al admin. */
export async function postBeDeploy(
  serviceSlug: string,
  body: PostBeDeployBody,
): Promise<PostBeDeployResponse> {
  const res = await mcp.post<PostBeDeployResponse>(
    `/api/management/services/${serviceSlug}/deploy`,
    body,
  );
  return res.data;
}

/** Seguimiento en vivo de UN deploy: pasa directo al agente de `.1` y
 *  devuelve status + steps (compose pull/up/prune con exit code). Usar
 *  `remote_deploy_id` (viene en `PostBeDeployResponse.remote_deploy_id`),
 *  NO el `id` local del `be_deploy_request`. */
export async function getBeDeploy(
  serviceSlug: string,
  remoteDeployId: number,
): Promise<GetBeDeployDetail> {
  const res = await mcp.get<GetBeDeployDetail>(
    `/api/management/services/${serviceSlug}/deploy/${remoteDeployId}`,
  );
  return res.data;
}

// ---- Wrapper de mount manual (rollback sandbox FE, Fase 4 de #2114) --

/** Encola un mount MANUAL de la imagen FE `repo:tag` como contenedor
 *  `<fp_slug>` en el sandbox. Trigger='manual' — sirve para volver a una
 *  versión anterior (la última se auto-montea al pushear). Idempotente
 *  por image-id: si ya corre esa imagen → `ignored_same_digest`. Gate:
 *  `read_full` sobre el FP (mismo umbral que ver el listado). */
export async function postRegistryMount(
  body: PostRegistryMountBody,
): Promise<PostRegistryMountResponse> {
  const res = await mcp.post<PostRegistryMountResponse>(
    "/api/management/registry/mount",
    body,
  );
  return res.data;
}

// ---- Registry tokens (workflow fe_registry_push) --------------------
//
// Credenciales long-lived para el `docker login` contra
// `registry.local`. El plano solo viene en la respuesta del POST
// (una sola vez). Ver `types.RegistryToken`.

/** Mint de un token de registry. El plano viaja UNA sola vez en la
 *  response — guardar antes de cerrar el modal. `label` opcional pero
 *  recomendado (ayuda a distinguir tokens en la lista). */
export async function postRegistryToken(
  body: { label?: string },
): Promise<RegistryTokenMintResponse> {
  const res = await mcp.post<RegistryTokenMintResponse>(
    "/api/management/registry/token",
    body,
  );
  return res.data;
}

/** Listado de tokens del caller. Response envuelto como `{items|tokens: […]}`
 *  o array plano según el back — el consumer normaliza. Sin secretos: solo
 *  metadata (label, created_at, last_used_at, revoked). */
export async function getRegistryTokens(): Promise<RegistryToken[]> {
  const res = await mcp.get<unknown>("/api/management/registry/token");
  const raw = res.data;
  if (Array.isArray(raw)) return raw as RegistryToken[];
  const obj = raw as { items?: unknown; tokens?: unknown } | null;
  if (obj) {
    if (Array.isArray(obj.items)) return obj.items as RegistryToken[];
    if (Array.isArray(obj.tokens)) return obj.tokens as RegistryToken[];
  }
  return [];
}

/** Revoca un token por `id`. Cualquier máquina que lo estuviera usando
 *  pierde el login inmediatamente. Idempotente. */
export async function deleteRegistryToken(id: number): Promise<void> {
  await mcp.delete(`/api/management/registry/token/${id}`);
}
