import { mcp } from "./managementClient";
import type {
  ProdMountDetail,
  ProdStatusResponse,
  PromoteProdMountBody,
  PromoteProdMountResponse,
  RegistryMountsResponse,
  RegistryReposResponse,
} from "./types";

/** Listado de imágenes FE del registry agrupadas por FP (source del selector
 *  de tags a promover en `/deployments`). Filtrado por `read_full`. Es Fase 2
 *  del epic 1823 — vive acá porque el consumer único hoy es el flow de Fase 3
 *  (prod). Si `registry_reachable=false`, cae al cache local `registry_image`. */
export async function getRegistryRepos(): Promise<RegistryReposResponse> {
  const res = await mcp.get<RegistryReposResponse>(
    "/api/management/registry/repos",
  );
  return res.data;
}

/** Estado + historial de `fe_mount_request` por FrontendProject accesible.
 *  `items[].current_mounted.tag` es la única fuente correcta del "tag
 *  corriendo AHORA en el contenedor del FP en sandbox" — el heurístico
 *  local (último `pushed_at` del registry) miente cuando el user hace un
 *  rollback manual: el push más nuevo sigue siendo la imagen recién
 *  pusheada, pero el contenedor corre la anterior. */
export async function getRegistryMounts(): Promise<RegistryMountsResponse> {
  const res = await mcp.get<RegistryMountsResponse>(
    "/api/management/registry/mounts",
  );
  return res.data;
}

/** Snapshot agregado por FP: qué tag corre AHORA en producción (según el
 *  mount-server remoto de 10.66.66.1) + historial local de promociones.
 *  Si `remote_reachable=false`, `items[].remote` queda null; el historial
 *  local igual se devuelve. Filtrado por `read_full` del caller. */
export async function getProdStatus(): Promise<ProdStatusResponse> {
  const res = await mcp.get<ProdStatusResponse>(
    "/api/management/registry/prod-status",
  );
  return res.data;
}

/** Dispara una promoción `repo:tag` al host de producción (o rollback, es
 *  la misma llamada con un tag viejo). 202 con `status='requested'` en
 *  happy path; `status='request_failed'` con `detail` si el remoto rechazó
 *  (401/403/404/400/unreachable). Gate por capability `promote_prod` sobre
 *  el FP — sin el grant, 403. */
export async function promoteProdMount(
  body: PromoteProdMountBody,
): Promise<PromoteProdMountResponse> {
  const res = await mcp.post<PromoteProdMountResponse>(
    "/api/management/registry/prod-mount",
    body,
  );
  return res.data;
}

/** Seguimiento en vivo de UN mount remoto: devuelve `{mount, steps[]}`.
 *  `remote_mount_id` es el id del server REMOTO (viene en `.remote_mount_id`
 *  de `PromoteProdMountResponse` o en `promotions.last.remote_mount_id` de
 *  `getProdStatus`). Truth del status agregado: `mount.status`. */
export async function getProdMount(
  remoteMountId: number,
): Promise<ProdMountDetail> {
  const res = await mcp.get<ProdMountDetail>(
    `/api/management/registry/prod-mount/${remoteMountId}`,
  );
  return res.data;
}
