import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
} from "@tanstack/react-query";
import { mcp } from "../../../api/managementClient";
import {
  CANONICAL_WORKTREE_LABEL,
  MOUNT_PRIORITY_VALUES,
  type MountState,
  type ReleaseMountResponse,
  type RequestMountBody,
  type RequestMountResponse,
} from "../../../api/types";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import {
  clearLeaseToken,
  getLeaseToken,
  setLeaseToken,
} from "../utils/leaseTokenStorage";

export type SwitchWorktreeResult =
  | { kind: "released"; data: ReleaseMountResponse }
  | { kind: "mounted"; data: RequestMountResponse };

export interface SwitchWorktreeState {
  /** `mutate(label)` aplica ese worktree al sandbox. */
  mutation: UseMutationResult<SwitchWorktreeResult, unknown, string>;
  /** Mount efectivo (el prop, o el de la cache compartida). */
  mount: MountState | null;
  appliedLabel: string;
  /** Nadie tiene el lease. */
  isFree: boolean;
  isHeldByMe: boolean;
  /** El lease está en manos de otro dev → el flip necesita `preempt`. */
  requiresPreempt: boolean;
}

/** Flip del worktree aplicado del sandbox. Extraído de `SwitchWorktreePopover`
 *  cuando la matriz BE (#2387) sumó su propio botón "Llevar a Sandbox" por
 *  worktree: la regla de cuándo el flip es un `release` y cuándo un `mount`
 *  con `preempt` es de negocio, y dos copias divergen en el primer ajuste.
 *
 *  Comportamiento:
 *   - Target `canonical` con lease propio → `POST /mount/release` (el sandbox
 *     vuelve solo a canonical, y así no se consume un lease para nada).
 *   - Cualquier otro caso → `POST /mount { label, priority: med, preempt }`,
 *     con `preempt` sólo cuando el lease es de otro dev. El caller decide si
 *     ofrece la acción según `requiresPreempt` + capability `override_mount`.
 *
 *  `mount` opcional: sin él lee la cache de `["getMountState", slug]` — misma
 *  query key que el panel, así el consumer no la vuelve a pedir. */
export function useSwitchWorktree(
  serviceSlug: string,
  mount?: MountState | null,
  options?: { enabled?: boolean },
): SwitchWorktreeState {
  const { workspace } = useWorkspace();
  const qc = useQueryClient();

  const mountQuery = useQuery({
    queryKey: ["getMountState", serviceSlug],
    queryFn: async () =>
      (
        await mcp.get<MountState>(
          `/api/management/services/${serviceSlug}/mount`,
        )
      ).data,
    enabled: (options?.enabled ?? true) && mount == null,
    staleTime: 5 * 60 * 1000,
    refetchOnMount: false,
  });
  const effectiveMount = mount ?? mountQuery.data ?? null;

  const appliedLabel =
    effectiveMount?.applied_label ?? CANONICAL_WORKTREE_LABEL;
  const holderId =
    effectiveMount?.lease?.held_by_dev_id ??
    effectiveMount?.held_by_dev_id ??
    null;
  const isFree = holderId == null;
  const isHeldByMe = holderId === workspace.me.id;
  const requiresPreempt = !isFree && !isHeldByMe;

  const mutation = useMutation<SwitchWorktreeResult, unknown, string>({
    mutationFn: async (targetLabel) => {
      if (targetLabel === CANONICAL_WORKTREE_LABEL && isHeldByMe) {
        const token = getLeaseToken(serviceSlug);
        if (!token) {
          throw new Error(
            "No hay lease_token guardado en la sesión — no puedo liberar el " +
            "lease. Usá 'Opciones avanzadas' para reclamar canonical de nuevo.",
          );
        }
        const res = await mcp.post<ReleaseMountResponse>(
          `/api/management/services/${serviceSlug}/mount/release`,
          { lease_token: token },
        );
        return { kind: "released", data: res.data };
      }
      const body: RequestMountBody = {
        label: targetLabel,
        priority: MOUNT_PRIORITY_VALUES.med,
        preempt: requiresPreempt,
        source_plan_id: null,
      };
      const res = await mcp.post<RequestMountResponse>(
        `/api/management/services/${serviceSlug}/mount`,
        body,
      );
      return { kind: "mounted", data: res.data };
    },
    onSuccess: (result) => {
      if (result.kind === "mounted" && result.data.state === "granted") {
        setLeaseToken(serviceSlug, result.data.lease_token);
      }
      if (result.kind === "released") {
        clearLeaseToken(serviceSlug);
      }
      qc.invalidateQueries({ queryKey: ["getMountState", serviceSlug] });
      qc.invalidateQueries({ queryKey: ["getMountsBulk"] });
      qc.invalidateQueries({ queryKey: ["mountLeaseToken", serviceSlug] });
    },
  });

  return {
    mutation,
    mount: effectiveMount,
    appliedLabel,
    isFree,
    isHeldByMe,
    requiresPreempt,
  };
}
