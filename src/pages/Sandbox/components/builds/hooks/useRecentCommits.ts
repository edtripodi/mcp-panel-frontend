import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  getMountRecentCommits,
  type GetMountRecentCommitsParams,
} from "../../../../../api/managementClient";
import type { MountRecentCommitsResponse } from "../../../../../api/types";

const COMMITS_STALE_MS = 30 * 1000;

export interface UseRecentCommitsOptions extends GetMountRecentCommitsParams {
  enabled?: boolean;
}

/** Commits recientes de una ref. Contrato v2 mount-server (directive
 *  #2436): con `branch` pasado, `commits[]` son los primeros `limit` del
 *  `git log` de esa rama y `page.has_more` dice si queda más. Sin `branch`,
 *  se comporta pre-v2 (HEAD del worktree).
 *
 *  `placeholderData: keepPreviousData` sostiene el listado anterior mientras
 *  llega la ventana más grande → el "Cargar más" (que sube el `limit`) no
 *  titila.
 *
 *  La key incluye `worktree/branch/limit` para que cambiar cualquiera
 *  dispare fetch. */
export function useRecentCommits(
  serviceSlug: string,
  options: UseRecentCommitsOptions = {},
) {
  const { enabled = true, ...params } = options;
  return useQuery<MountRecentCommitsResponse>({
    queryKey: [
      "mountRecentCommits",
      serviceSlug,
      params.worktree ?? null,
      params.branch ?? null,
      params.limit ?? null,
    ],
    queryFn: () => getMountRecentCommits(serviceSlug, params),
    enabled: enabled && !!serviceSlug,
    staleTime: COMMITS_STALE_MS,
    refetchOnMount: false,
    placeholderData: keepPreviousData,
    retry: false,
  });
}
