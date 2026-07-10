import { AxiosError } from "axios";

/** True cuando el error de un endpoint git-enriquecido (#1766/#1767/#1768/#1781)
 *  refleja host git caído / no configurado (502 / 503). Distingue de otros 5xx
 *  para renderizar un banner suave "host no responde" en vez del rojo genérico. */
export function isGitHostUnavailable(err: unknown): boolean {
  if (!(err instanceof AxiosError)) return false;
  const s = err.response?.status;
  return s === 502 || s === 503;
}

/** True cuando el error es un 404 emitido por el enrich (`worktree_not_found`,
 *  `service_not_found`, `mount_not_initialized`). Retorna el code cuando lo
 *  puede extraer del payload, o null si no es reconocible. */
export function extractMountNotFoundCode(
  err: unknown,
): "worktree_not_found" | "service_not_found" | "mount_not_initialized" | null {
  if (!(err instanceof AxiosError)) return null;
  if (err.response?.status !== 404) return null;
  const data = err.response.data as { error?: string } | undefined;
  const code = data?.error;
  if (
    code === "worktree_not_found" ||
    code === "service_not_found" ||
    code === "mount_not_initialized"
  ) {
    return code;
  }
  return null;
}
