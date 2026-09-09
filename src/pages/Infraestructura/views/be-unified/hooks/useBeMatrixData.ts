import { useQueries, useQuery } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { useMemo } from "react";
import {
  getWorktreeGitStatus,
  listBeDeploys,
  listServiceBuilds,
  mcp,
} from "../../../../../api/managementClient";
import {
  normalizeMountWorktrees,
  type BuildRequest,
  type ListBeDeploysResponse,
  type ListServiceBuildsResponse,
  type MountBulkAppliedGit,
  type MountRecentCommitsResponse,
  type MountState,
  type WorktreeGitStatusResponse,
} from "../../../../../api/types";
import type { BeCommitMatrix } from "../../../types/beCommitMatrix";
import type { BeLayeredModel } from "../../../types/beLayeredModel";
import { useBeCommitMatrix } from "./useBeCommitMatrix";
import { useBeLayeredModel } from "./useBeLayeredModel";

const MOUNT_STALE_MS = 5 * 60 * 1000;
/** Cadencia de refetch mientras hay un job en vuelo (build o deploy). Es lo
 *  que hace avanzar el cronómetro de los banners: sin `setInterval` propio, el
 *  relativo se recalcula en cada re-render que dispara el refetch. */
const IN_FLIGHT_POLL_MS = 5_000;
/** Referencia estable para el caso "todavía no cargó": un `[]` literal nuevo
 *  en cada render invalidaría el `useMemo` de `useBeLayeredModel`. */
const NO_BUILDS: BuildRequest[] = [];

export interface BeMatrixDataInput {
  serviceSlug: string;
  /** Git del worktree aplicado + SHA canonical, del bulk enriquecido
   *  (`?enrich=git`). El detalle `/mount` no expone git. */
  appliedGit: MountBulkAppliedGit | null;
  canonicalHeadSha: string | null;
  /** Commits por worktree a pedir. El BE topea en 50. */
  logLimit: number;
}

export interface BeMatrixData {
  mount: MountState | null;
  layered: BeLayeredModel;
  matrix: BeCommitMatrix;
  /** Build `pending`/`running` más reciente — insumo del banner Sandbox. */
  activeBuild: BuildRequest | null;
  /** Filas con imagen construida — insumo del banner Sandbox. */
  builtCount: number;
  /** Ref y short SHA de lo que corre hoy en el sandbox. */
  appliedRef: string | null;
  appliedShort: string | null;
  /** SHA (corto) de la imagen que corre en prod — insumo del drift chip. */
  prodSha: string | null;
  isLoadingMount: boolean;
  /** Errores de las 3 queries principales, en orden de aparición. El panel
   *  los pinta con `ApiErrorMessage` inline (peculiaridad #1: sin toasts). */
  errors: unknown[];
  /** `true` mientras se re-piden los logs de git (ej. al expandir el límite). */
  isFetchingLog: boolean;
}

/** Capa de datos de la matriz BE (#2387). Junta las 5 queries del panel, las
 *  pasa por `useBeLayeredModel` → `useBeCommitMatrix` y deriva lo que los
 *  banners necesitan.
 *
 *  Existe para que el orquestador tenga **una sola** razón de cambio
 *  ("componer la página BE para un slug"): acá vive "de dónde salen los datos
 *  de un backend", que cambia por motivos propios (endpoints nuevos, cadencia
 *  de polling, fallbacks del host git).
 *
 *  Todas las query keys son las que ya usaban las vistas previas ⇒ dedup
 *  automático cross-view, sin invalidaciones extra. */
export function useBeMatrixData(input: BeMatrixDataInput): BeMatrixData {
  const { serviceSlug, appliedGit, canonicalHeadSha, logLimit } = input;

  const mountQuery = useQuery({
    queryKey: ["getMountState", serviceSlug],
    queryFn: async () =>
      (
        await mcp.get<MountState>(
          `/api/management/services/${serviceSlug}/mount`,
        )
      ).data,
    staleTime: MOUNT_STALE_MS,
    refetchOnMount: false,
  });
  const mount = mountQuery.data ?? null;

  const buildsQuery = useQuery({
    queryKey: ["listServiceBuilds"],
    queryFn: listServiceBuilds,
    staleTime: 15_000,
    refetchInterval: (query) =>
      hasBuildInFlight(query.state.data, serviceSlug)
        ? IN_FLIGHT_POLL_MS
        : false,
  });
  const builds: BuildRequest[] =
    buildsQuery.data?.items.find((it) => it.service_slug === serviceSlug)
      ?.history ?? NO_BUILDS;

  const deploysQuery = useQuery({
    queryKey: ["infra", "prod", "be", "deploys"],
    queryFn: listBeDeploys,
    refetchInterval: (query) =>
      hasDeployInFlight(query.state.data, serviceSlug)
        ? IN_FLIGHT_POLL_MS
        : false,
  });
  const deploysItem =
    deploysQuery.data?.items.find((it) => it.service_slug === serviceSlug) ??
    null;

  // Labels a enriquecer. Incluye los que el layered model **sintetiza** cuando
  // el backend devuelve `worktrees: []` (canonical siempre; `applied_label` y
  // `lease.held_label` cuando difieren): sin ese push la card sintetizada nunca
  // sale de "enriquecimiento en camino".
  const worktreeLabels = useMemo(() => {
    const labels = normalizeMountWorktrees(mount)
      .map((wt) => wt.label)
      .filter((l): l is string => !!l);
    labels.push("canonical");
    if (mount?.applied_label) labels.push(mount.applied_label);
    const held = mount?.lease?.held_label;
    if (held) labels.push(held);
    return Array.from(new Set(labels));
  }, [mount]);

  const worktreeGitQueries = useQueries({
    queries: worktreeLabels.map((label) => ({
      queryKey: ["worktreeGit", serviceSlug, label, logLimit] as const,
      queryFn: () =>
        getWorktreeGitStatus(serviceSlug, label, { log_limit: logLimit }),
      staleTime: 30_000,
      enabled: !!label,
      // El daemon `git_read` tira 5xx transitorios cuando el host no responde
      // (bug #2217): reintento con backoff sólo en 5xx.
      retry: (failureCount: number, err: unknown) => {
        if (failureCount >= 2) return false;
        const status =
          err instanceof AxiosError ? err.response?.status ?? 0 : 0;
        return status >= 500;
      },
      retryDelay: (attempt: number) => Math.min(1000 * 2 ** attempt, 15_000),
    })),
  });
  const worktreeGitByLabel = useMemo(() => {
    const map = new Map<string, WorktreeGitStatusResponse>();
    worktreeLabels.forEach((label, i) => {
      const data = worktreeGitQueries[i]?.data;
      if (data) map.set(label, data);
    });
    return map;
  }, [worktreeLabels, worktreeGitQueries]);

  // Fallback `recent_commits` — sólo para labels cuyo git status no respondió
  // (evita fan-out doble mientras el enriquecido carga).
  const recentCommitsQueries = useQueries({
    queries: worktreeLabels.map((label, i) => {
      const hasGitStatus = !!worktreeGitQueries[i]?.data;
      return {
        queryKey: [
          "mountRecentCommits",
          serviceSlug,
          label,
          logLimit,
        ] as const,
        queryFn: async () =>
          (
            await mcp.get<MountRecentCommitsResponse>(
              `/api/management/services/${serviceSlug}/mount/recent_commits`,
              { params: { worktree: label, limit: logLimit } },
            )
          ).data,
        staleTime: 30_000,
        enabled: !!label && !hasGitStatus,
      };
    }),
  });
  const recentCommitsByLabel = useMemo(() => {
    const map = new Map<string, MountRecentCommitsResponse>();
    worktreeLabels.forEach((label, i) => {
      const data = recentCommitsQueries[i]?.data;
      if (data) map.set(label, data);
    });
    return map;
  }, [worktreeLabels, recentCommitsQueries]);

  const layered = useBeLayeredModel({
    mount,
    builds,
    deploys: deploysItem,
    appliedGit,
    canonicalHeadSha,
    worktreeGitByLabel,
    recentCommitsByLabel,
  });
  const matrix = useBeCommitMatrix(layered);

  const activeBuild = useMemo(
    () =>
      builds
        .filter((b) => b.status === "pending" || b.status === "running")
        .sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null,
    [builds],
  );

  const builtCount = useMemo(
    () =>
      matrix.groups.reduce(
        (acc, g) => acc + g.rows.filter((r) => r.sbx.state === "built").length,
        0,
      ),
    [matrix],
  );

  const appliedWt = layered.worktrees.find((wt) => wt.isApplied) ?? null;

  return {
    mount,
    layered,
    matrix,
    activeBuild,
    builtCount,
    appliedRef:
      appliedWt?.branch ?? appliedWt?.git?.ref ?? appliedGit?.ref ?? null,
    appliedShort:
      appliedWt?.git?.head_short ??
      (layered.appliedSha ? layered.appliedSha.slice(0, 7) : null),
    prodSha: layered.prod.runningImage?.build.result?.sha ?? null,
    isLoadingMount: mountQuery.isLoading,
    errors: [mountQuery.error, buildsQuery.error, deploysQuery.error].filter(
      (e) => e != null,
    ),
    isFetchingLog: worktreeGitQueries.some((q) => q.isFetching),
  };
}

function hasBuildInFlight(
  data: ListServiceBuildsResponse | undefined,
  slug: string,
): boolean {
  const history =
    data?.items.find((it) => it.service_slug === slug)?.history ?? [];
  return history.some((b) => b.status === "pending" || b.status === "running");
}

function hasDeployInFlight(
  data: ListBeDeploysResponse | undefined,
  slug: string,
): boolean {
  const history =
    data?.items.find((it) => it.service_slug === slug)?.history ?? [];
  return history.some(
    (d) => d.status === "requested" || d.status === "running",
  );
}
