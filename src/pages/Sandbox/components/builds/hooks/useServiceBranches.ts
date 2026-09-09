import { useQuery } from "@tanstack/react-query";
import {
  getServiceBranches,
  type GetServiceBranchesParams,
} from "../../../../../api/managementClient";
import type { ServiceBranchesResponse } from "../../../../../api/types";

const BRANCHES_STALE_MS = 30 * 1000;

export interface UseServiceBranchesOptions extends GetServiceBranchesParams {
  /** Gate del fetch — típicamente `pickerOpen` para no cargar mientras el
   *  modal está cerrado o el modo `commit` no está activo. */
  enabled?: boolean;
}

/** Ramas del repo + worktrees en disco de un service. Contrato v2 del
 *  mount-server (directive #2436). El listado de ramas es idéntico entre
 *  worktrees (todos comparten refs) — `worktree=` sólo elige desde qué
 *  árbol físico se lee, por eso está fuera de la key (mismo cache para
 *  todos los worktrees).
 *
 *  Retro-compat: mount-server pre-v2 devuelve 404 acá. El caller decide
 *  cómo degradar (fallback al mecanismo viejo del picker). */
export function useServiceBranches(
  serviceSlug: string,
  options: UseServiceBranchesOptions = {},
) {
  const { enabled = true, ...params } = options;
  return useQuery<ServiceBranchesResponse>({
    queryKey: [
      "serviceBranches",
      serviceSlug,
      params.include_remote ?? true,
      params.limit ?? null,
      params.counts ?? true,
    ],
    queryFn: () => getServiceBranches(serviceSlug, params),
    enabled: enabled && !!serviceSlug,
    staleTime: BRANCHES_STALE_MS,
    refetchOnMount: false,
    retry: false,
  });
}
