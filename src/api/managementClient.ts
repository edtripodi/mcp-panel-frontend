import axios, { AxiosError } from "axios";
import { redirectToLogin } from "../auth/session";
import { getAccessToken } from "../auth/token";
import { MCP_API_BASE } from "../lib/config";
import { getMockAdapter } from "../mocks";
import type {
  BeProdStatusResponse,
  BranchOpBody,
  BuildRequest,
  CommandsResponse,
  GetBeDeployDetail,
  HostTokenMintRequest,
  HostTokenMintResponse,
  HostTokensListResponse,
  ListBeDeploysResponse,
  ListServiceBuildsResponse,
  MigrationsHistoryResponse,
  MigrationsLiveResponse,
  MountDiffResponse,
  MountRecentCommitsResponse,
  OpsJob,
  PlanCommitsResponse,
  PostBeDeployBody,
  PostBeDeployResponse,
  PostBeOperationResponse,
  PostExecBody,
  PostExecResponse,
  PostMigrateBody,
  PostRegistryMountBody,
  PostRegistryMountResponse,
  PostRestartBody,
  PostServiceBuildBody,
  PostServiceBuildResponse,
  RegistryDownloadsCatalogResponse,
  RegistryDownloadTokenResponse,
  RegistryReposResponse,
  RegistryToken,
  RegistryTokenMintResponse,
  ServiceBranchesResponse,
  WorktreeGitStatusResponse,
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
// (una sola vez). Ver types.RegistryToken.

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

// ---- Registry downloads (pull path, TTL 900s) -----------------------
//
// Contraparte del push: catálogo de dev tools (rpimaker, …) + mint
// efímero de credencial para `docker pull`. Consumido por la tab
// "Descargas" de `/profile`. Server-side auditado como
// `registry.download_token`.

/** Catálogo de descargables. Sin secretos — se puede pedir al montar la
 *  pantalla. `ttl_segundos` es el TTL de los tokens que se van a mintear,
 *  informativo. */
export async function getRegistryDownloads(): Promise<RegistryDownloadsCatalogResponse> {
  const res = await mcp.get<RegistryDownloadsCatalogResponse>(
    "/api/management/registry/downloads",
  );
  return res.data;
}

/** Mintea el token efímero para bajar la imagen `clave`. El plano viaja
 *  UNA sola vez (embebido en el paso `sensible: true`). NO persistir. */
export async function mintRegistryDownloadToken(
  clave: string,
): Promise<RegistryDownloadTokenResponse> {
  const res = await mcp.post<RegistryDownloadTokenResponse>(
    `/api/management/registry/downloads/${encodeURIComponent(clave)}/token`,
  );
  return res.data;
}

// ---- Host tokens (plan #3428 — self-service credenciales de máquina) --
//
// Un token por dev por host. TTL 180d, cap 5 por dev (configurable env).
// Endpoints REST autenticados con el JWT del SSO — cada dev administra
// SÓLO los suyos (no existe `target_dev_id`). El plano vuelve UNA sola
// vez en la respuesta del POST y no se persiste server-side. Consumidor
// final del token: `mcp_login --token <T>` (plan #3429), que lo escribe
// tanto en `~/.claude.json` (Claude Code) como en `credentials.json`
// (hooks del host).

/** Lista los host tokens del caller + límites configurables por env.
 *  `max_per_dev` / `default_ttl_days` / `max_ttl_days` vienen en la
 *  respuesta a propósito — el FE NO debe hardcodearlos. */
export async function getHostTokens(): Promise<HostTokensListResponse> {
  const res = await mcp.get<HostTokensListResponse>(
    "/api/management/host_tokens",
  );
  return res.data;
}

/** Emite un host token. El plano vuelve UNA sola vez en `.token` — si el
 *  dev cierra el modal sin copiarlo hay que emitir otro. Errores del BE:
 *
 *  - `400 name_required` con `hint` cuando `name` viene vacío o sólo
 *    espacios — `ApiErrorMessage` lo renderiza sin trabajo extra.
 *  - `409 too_many_tokens` con `{live, suggestion}` — el consumer parsea
 *    el payload crudo del axios error (guard `parseTooManyTokens` en el
 *    modal) porque `extractApiError` colapsa el shape y se pierde la
 *    sugerencia estructurada. */
export async function postHostToken(
  body: HostTokenMintRequest,
): Promise<HostTokenMintResponse> {
  const res = await mcp.post<HostTokenMintResponse>(
    "/api/management/host_tokens",
    body,
  );
  return res.data;
}

/** Revoca un host token propio. Idempotente hacia afuera pero **el status
 *  no**: revocar uno ya revocado devuelve **404** (no 200). El consumer
 *  atrapa el 404 en el `mutationFn` y lo trata como éxito, así un
 *  reintento del user tras un timeout no muestra un error espurio. */
export async function deleteHostToken(id: number): Promise<void> {
  await mcp.delete(`/api/management/host_tokens/${id}`);
}

// ---- Wrappers de git enriquecido del sandbox (FRs #1768/#1781) ------

/** Log + status del worktree `label`. `log_limit` default 10, max 50 en el
 *  BE. `ahead`/`behind` se computan contra el upstream configurado del branch
 *  (no contra canonical — para eso, `getMountDiff`). */
export async function getWorktreeGitStatus(
  serviceSlug: string,
  label: string,
  options?: { log_limit?: number },
): Promise<WorktreeGitStatusResponse> {
  const params: Record<string, string | number> = {};
  if (options?.log_limit != null) params.log_limit = options.log_limit;
  const res = await mcp.get<WorktreeGitStatusResponse>(
    `/api/management/services/${serviceSlug}/worktrees/${label}/git`,
    { params },
  );
  return res.data;
}

/** Diff entre dos worktrees del mismo service. Default `left=canonical`,
 *  `right` obligatorio. Devuelve `ahead/behind/files_changed/±lines` — no
 *  el patch. On-demand desde el botón "Diff canonical" de `WorktreeLayerCard`. */
export async function getMountDiff(
  serviceSlug: string,
  params: { left?: string; right: string },
): Promise<MountDiffResponse> {
  const res = await mcp.get<MountDiffResponse>(
    `/api/management/services/${serviceSlug}/mount/diff`,
    { params: { left: params.left ?? "canonical", right: params.right } },
  );
  return res.data;
}

// ---- /branches + /mount/recent_commits v2 (directive #2436) --------

export interface GetServiceBranchesParams {
  /** Default `canonical`. Como las refs son del repo, sólo elige desde qué
   *  árbol físico se lee — el listado devuelto es idéntico entre worktrees. */
  worktree?: string;
  /** Default true. false = sólo ramas locales. */
  include_remote?: boolean;
  /** Default 200, máx 1000. Si el resultado recorta,
   *  `response.totals.truncated === true`. */
  limit?: number;
  /** Default true. false saltea `rev-list --count` por rama (más rápido si
   *  hay muchas ramas). */
  counts?: boolean;
}

/** Ramas del repo + worktrees en disco de un service. Endpoint v2 del
 *  mount-server. Errores: 404 `service_not_found`, 502/503 host git caído. */
export async function getServiceBranches(
  serviceSlug: string,
  params: GetServiceBranchesParams = {},
): Promise<ServiceBranchesResponse> {
  const query: Record<string, string | number | boolean> = {};
  if (params.worktree != null) query.worktree = params.worktree;
  if (params.include_remote != null) query.include_remote = params.include_remote;
  if (params.limit != null) query.limit = params.limit;
  if (params.counts != null) query.counts = params.counts;
  const res = await mcp.get<ServiceBranchesResponse>(
    `/api/management/services/${serviceSlug}/branches`,
    { params: query },
  );
  return res.data;
}

export interface GetMountRecentCommitsParams {
  /** Default `canonical`. */
  worktree?: string;
  /** Nombre de rama (local `master` o remota `origin/foo`), tag o SHA
   *  arbitrario. Sin `branch`, comportamiento pre-v2 = HEAD del worktree.
   *  Alias server-side: `ref=`. */
  branch?: string;
  /** Default 5, máx 50 (pre-v2 era 20). */
  limit?: number;
}

/** Commits recientes de una ref. Aditivo sobre el shape pre-v2: sin
 *  `branch` se comporta idéntico al viejo (HEAD del worktree). Errores v2:
 *  404 `ref_not_found` (rama inexistente), 400 `invalid_ref` (nombre
 *  malformado). El bloque `page` en la response sólo lo emite v2.
 *
 *  El contrato v2 también acepta `?offset=`, pero los consumers actuales
 *  (`SelectorCommit`) piden el batch entero con `limit` alto, así que el
 *  param no está expuesto acá — agregarlo cuando haya un consumer que lo use. */
export async function getMountRecentCommits(
  serviceSlug: string,
  params: GetMountRecentCommitsParams = {},
): Promise<MountRecentCommitsResponse> {
  const query: Record<string, string | number> = {};
  if (params.worktree != null) query.worktree = params.worktree;
  if (params.branch != null) query.branch = params.branch;
  if (params.limit != null) query.limit = params.limit;
  const res = await mcp.get<MountRecentCommitsResponse>(
    `/api/management/services/${serviceSlug}/mount/recent_commits`,
    { params: query },
  );
  return res.data;
}

// ---- Registry repos (opcional Fase 3 — tags no-buildeados) ----------

/** Listado del registry agrupado por FP. Opcionalmente filtrable con
 *  `fp_slug=<x>` para narrow-down. `registry_reachable=false` cuando el
 *  registry no respondió — `images` caen al cache local parcial. */
export async function getRegistryRepos(
  fpSlug?: string,
): Promise<RegistryReposResponse> {
  const params: Record<string, string> = {};
  if (fpSlug) params.fp_slug = fpSlug;
  const res = await mcp.get<RegistryReposResponse>(
    "/api/management/registry/repos",
    { params },
  );
  return res.data;
}

// ---- Ops async: branch_op + polling ops_jobs (FR #1900) --------------

/** Dispara una operación async sobre el lease/worktrees. Devuelve el `id`
 *  del `ops_job` para polling con `getOpsJob`. Gate: `manage_grants` global
 *  para `steal_lease`, `heldByMe` para `release_lease`. */
export async function postBranchOp(
  serviceSlug: string,
  body: BranchOpBody,
): Promise<{ job_id: number }> {
  const res = await mcp.post<{ job_id: number }>(
    `/api/management/services/${serviceSlug}/branch_op`,
    body,
  );
  return res.data;
}

/** Poll del estado puntual de un `ops_job`. `status ∈ {queued, running, done,
 *  failed}` — el consumer detiene el polling en done|failed. */
export async function getOpsJob(jobId: number): Promise<OpsJob> {
  const res = await mcp.get<OpsJob>(`/api/management/ops_jobs/${jobId}`);
  return res.data;
}

// ---- Plan → commits (FR #1899, tab "Commits" del PlansModal) ---------

/** Commits atribuidos al plan agrupados por dev. Nice-to-have para el tab
 *  "Commits" del `PlansModal` cuando abre desde un `PlanChip`. */
export async function getPlanCommits(
  planId: number,
): Promise<PlanCommitsResponse> {
  const res = await mcp.get<PlanCommitsResponse>(
    `/api/management/plans/${planId}/commits`,
  );
  return res.data;
}

// ---- Operativa BE (sprint 128, plan #2528) -----------------------------
//
// 8 endpoints cerrados en la macro cross-stack #2512:
//  - GET  /services/prod-status                — vista global polleable 30s
//  - GET  /services/{slug}/migrations          — drift EN VIVO (CARO ~4s)
//  - GET  /services/{slug}/migrations/history  — historial detect/apply
//  - POST /services/{slug}/migrate             — apply migraciones
//  - POST /services/{slug}/restart             — compose restart
//  - POST /services/{slug}/exec                — management command
//  - GET  /services/commands                   — historial /exec cross-BE
//  - GET  /services/deploys                    — ya existe (listBeDeploys)
//                                                sprint 128 lo extendió con
//                                                recreate + migrations.
// Fuente de verdad: EndpointDocs en `service:mcp` (get_endpoint_doc).

/** Estado actual de todos los backends en prod. Es BARATO (SQLite +
 *  `.deploy-history` del hook, NO levanta contenedores) — polleable 30s.
 *  `remote_reachable=false` → `remote:null` por item pero `promotions`
 *  sobrevive. Banner "host inalcanzable" en la UI. */
export async function getProdStatus(): Promise<BeProdStatusResponse> {
  const res = await mcp.get<BeProdStatusResponse>(
    "/api/management/services/prod-status",
  );
  return res.data;
}

/** Drift EN VIVO de UN backend en prod. **CARO (~4s)**: levanta un
 *  `compose run --rm` efímero del lado del hook. NO POLLEAR — sólo con
 *  botón explícito del user. `refresh=true` ignora el cache del hook (60s).
 *  Response shape es plural (`{projects: [...]}`) por diseño del hook,
 *  aunque hoy siempre trae 1 elemento por slug. */
export async function getServiceMigrations(
  serviceSlug: string,
  params?: { refresh?: boolean },
): Promise<MigrationsLiveResponse> {
  const query: Record<string, string | boolean> = {};
  if (params?.refresh) query.refresh = true;
  const res = await mcp.get<MigrationsLiveResponse>(
    `/api/management/services/${serviceSlug}/migrations`,
    { params: query },
  );
  return res.data;
}

/** Timeline paginado de fotos `detect`/`apply` de migraciones de un
 *  backend. `limit` 1–500 (default 50) + `offset`. El par detect/apply se
 *  cruza por `deploy_id` para reconstruir "qué migró el deploy N": los
 *  nombres concretos están en `pending` del detect (el apply sólo conoce
 *  apps via `applied_now`). `deploy_id: null` = lectura suelta de
 *  `/migrations` que cambió el estado, no un deploy. Más nuevo primero. */
export async function getServiceMigrationsHistory(
  serviceSlug: string,
  params?: { limit?: number; offset?: number },
): Promise<MigrationsHistoryResponse> {
  const query: Record<string, string | number> = {};
  if (params?.limit != null) query.limit = params.limit;
  if (params?.offset != null) query.offset = params.offset;
  const res = await mcp.get<MigrationsHistoryResponse>(
    `/api/management/services/${serviceSlug}/migrations/history`,
    { params: query },
  );
  return res.data;
}

/** Aplica migraciones pendientes de un backend contra la versión desplegada
 *  (detect+apply, sin redeploy). `version` opcional en body: default es la
 *  de `.deploy-history` del hook.
 *
 *  Gates: `operate_prod` sobre `service:<slug>` (403 sin él) + throttle
 *  120s por dev → 429 con `retry_after_s` y header `Retry-After` (admin
 *  exento). Consumer usa `retry: false` en la mutation y `parseRetryAfter`
 *  para el countdown. Falla en `migraciones: detect` = nada tocado. */
export async function postServiceMigrate(
  serviceSlug: string,
  body?: PostMigrateBody,
): Promise<PostBeOperationResponse> {
  const res = await mcp.post<PostBeOperationResponse>(
    `/api/management/services/${serviceSlug}/migrate`,
    body ?? {},
  );
  return res.data;
}

/** `docker compose restart` de un backend en producción — no toca imágenes,
 *  DB ni `.deploy-history`. `services` = nombres del compose (`gunicorn`,
 *  `celery_worker`, ...); vacío u omitido = todo el compose.
 *
 *  Gates: `operate_prod` + throttle 120s. Mismo shape de response que
 *  migrate (BeDeployRequest extendido con `remote`). Un solo step del lado
 *  del hook (`compose restart`). */
export async function postServiceRestart(
  serviceSlug: string,
  body?: PostRestartBody,
): Promise<PostBeOperationResponse> {
  const res = await mcp.post<PostBeOperationResponse>(
    `/api/management/services/${serviceSlug}/restart`,
    body ?? {},
  );
  return res.data;
}

/** Ejecuta UN management command de Django (sin el prefijo `python manage.py`)
 *  en el backend en prod, gobernado por la allowlist del hook. Body:
 *  `{command, args?, service?}` — `command` regex
 *  `^[A-Za-z][A-Za-z0-9_-]{0,63}$`, args `^[A-Za-z0-9@=:,./_-]{1,128}$`.
 *  Vetados siempre: `shell`, `dbshell`, `flush`, `sqlflush`, `migrate`,
 *  `makemigrations` (400 `command_denied`).
 *
 *  Gates: capability `exec_prod` sobre `service:<slug>` (separada de
 *  `operate_prod`) + throttle 120s → 429.
 *
 *  ⚠ Estado 2026-08-02: el hook de .1 todavía NO implementó `/be/exec` —
 *  responde 502 `request_failed` con la fila local registrada. La UI
 *  degrada con copy "exec aún no habilitado en el host" (ver
 *  `extractApiError`). */
export async function postServiceExec(
  serviceSlug: string,
  body: PostExecBody,
): Promise<PostExecResponse> {
  const res = await mcp.post<PostExecResponse>(
    `/api/management/services/${serviceSlug}/exec`,
    body,
  );
  return res.data;
}

/** Historial cross-backend de comandos ejecutados vía `/exec`, agrupado
 *  por service (`read_full`). Cada item trae `last` + `history`. Las filas
 *  `requested` se reconcilian en vivo al leer (fallback si el webhook se
 *  pierde). Mismo shape de agrupado que `listBeDeploys`. */
export async function listServiceCommands(): Promise<CommandsResponse> {
  const res = await mcp.get<CommandsResponse>(
    "/api/management/services/commands",
  );
  return res.data;
}
