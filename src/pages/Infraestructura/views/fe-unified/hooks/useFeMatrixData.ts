import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  getProdStatus,
  getRegistryMounts,
  getRegistryRepos,
} from "../../../../../api/prodRegistry";
import type {
  FeMountRequestRow,
  ProdStatusItem,
  Promotion,
  RegistryMountsItem,
  RegistryReposItem,
} from "../../../../../api/types";
import {
  feMatrixRowKey,
  type FeImageGroup,
  type FeImageMatrix,
  type FeImageRow,
} from "../../../types/feImageMatrix";

export interface UseFeMatrixDataResult {
  matrix: FeImageMatrix;
  registryItem: RegistryReposItem | null;
  mountsItem: RegistryMountsItem | null;
  prodItem: ProdStatusItem | null;
  registryReachable: boolean;
  remoteReachable: boolean;
  remoteError: string | null;
  isLoading: boolean;
  errors: unknown[];
}

const EMPTY_MATRIX: FeImageMatrix = {
  fpSlug: "",
  groups: [],
  imageRowCount: 0,
};

/** Cruza las 3 fuentes que el panel FE ya usaba (registry, mounts, prod
 *  status) y proyecta el modelo image-céntrico `FeImageMatrix`. Reusa las
 *  query keys literales de `FeUnifiedView` para dedup con el resto de la
 *  app — cualquier cambio de key acá deja huérfano al polling del modal de
 *  mount y a los invalidate del promote modal. */
export function useFeMatrixData({
  fpSlug,
}: {
  fpSlug: string | null;
}): UseFeMatrixDataResult {
  const reposQuery = useQuery({
    queryKey: ["getRegistryRepos"],
    queryFn: getRegistryRepos,
    staleTime: 30_000,
  });

  const mountsQuery = useQuery({
    queryKey: ["getRegistryMounts"],
    queryFn: getRegistryMounts,
    staleTime: 10_000,
  });

  const prodStatusQuery = useQuery({
    queryKey: ["getProdStatus"],
    queryFn: getProdStatus,
  });

  const registryItem = useMemo(() => {
    if (!fpSlug || !reposQuery.data) return null;
    return (
      reposQuery.data.items.find((it) => it.fp_slug === fpSlug) ?? null
    );
  }, [fpSlug, reposQuery.data]);

  const mountsItem = useMemo(() => {
    if (!fpSlug || !mountsQuery.data) return null;
    return (
      mountsQuery.data.items.find((it) => it.fp_slug === fpSlug) ?? null
    );
  }, [fpSlug, mountsQuery.data]);

  const prodItem = useMemo(() => {
    if (!fpSlug || !prodStatusQuery.data) return null;
    return (
      prodStatusQuery.data.items.find((it) => it.fp_slug === fpSlug) ?? null
    );
  }, [fpSlug, prodStatusQuery.data]);

  const matrix = useMemo<FeImageMatrix>(() => {
    if (!fpSlug || !registryItem) return { ...EMPTY_MATRIX, fpSlug: fpSlug ?? "" };
    return projectMatrix({ fpSlug, registryItem, mountsItem, prodItem });
  }, [fpSlug, registryItem, mountsItem, prodItem]);

  const errors = [
    reposQuery.error,
    mountsQuery.error,
    prodStatusQuery.error,
  ].filter((e) => e != null);

  return {
    matrix,
    registryItem,
    mountsItem,
    prodItem,
    registryReachable: reposQuery.data?.registry_reachable ?? false,
    remoteReachable: prodStatusQuery.data?.remote_reachable ?? false,
    remoteError: prodStatusQuery.data?.remote_error ?? null,
    isLoading:
      reposQuery.isLoading ||
      mountsQuery.isLoading ||
      prodStatusQuery.isLoading,
    errors,
  };
}

interface ProjectionInput {
  fpSlug: string;
  registryItem: RegistryReposItem;
  mountsItem: RegistryMountsItem | null;
  prodItem: ProdStatusItem | null;
}

function projectMatrix({
  fpSlug,
  registryItem,
  mountsItem,
  prodItem,
}: ProjectionInput): FeImageMatrix {
  const currentMounted = mountsItem?.current_mounted ?? null;
  const remote = prodItem?.remote ?? null;
  const promotionsByKey = indexPromotions(prodItem?.promotions.history ?? []);
  const activeReqByKey = indexActiveRequests(mountsItem?.history ?? []);

  const groups: FeImageGroup[] = [];
  let totalRows = 0;
  const orderedRepos = [...registryItem.repos].sort(compareReposByRole(fpSlug));
  for (const repo of orderedRepos) {
    const sortedImages = [...repo.images].sort(compareByPushedAtDesc);
    const rows: FeImageRow[] = sortedImages.map((image) => {
      const key = feMatrixRowKey(repo.repo, image.tag);
      const isMounted =
        currentMounted?.repo === repo.repo &&
        currentMounted?.tag === image.tag;
      const isCurrent =
        remote?.image_repo === repo.repo &&
        remote?.current_tag === image.tag;
      return {
        key,
        repo: repo.repo,
        tag: image.tag,
        image,
        sbx: {
          isMounted,
          activeRequest: activeReqByKey.get(key) ?? null,
        },
        prod: {
          isCurrent,
          lastPromotion: promotionsByKey.get(key) ?? null,
        },
      };
    });
    totalRows += rows.length;
    groups.push({ repo: repo.repo, rows });
  }

  return { fpSlug, groups, imageRowCount: totalRows };
}

function compareByPushedAtDesc(
  a: { pushed_at: string | null },
  b: { pushed_at: string | null },
): number {
  if (a.pushed_at == null && b.pushed_at == null) return 0;
  if (a.pushed_at == null) return 1;
  if (b.pushed_at == null) return -1;
  return b.pushed_at.localeCompare(a.pushed_at);
}

/** Prioridad de repo dentro de un FP (pedido del user 2026-08-28):
 *   0 → `<slug>_web` (el servible principal — siempre primero).
 *   2 → nombre contiene "smoke" o "test" (artefactos de smoke test — al final).
 *   1 → cualquier otro (repos secundarios entre medio).
 *  Desempate: alfabético para reproducibilidad entre renders. */
function compareReposByRole(fpSlug: string) {
  const primaryName = `${fpSlug}_web`;
  const priority = (repo: string): number => {
    if (repo === primaryName) return 0;
    const lower = repo.toLowerCase();
    if (lower.includes("smoke") || lower.includes("test")) return 2;
    return 1;
  };
  return (a: { repo: string }, b: { repo: string }): number => {
    const pa = priority(a.repo);
    const pb = priority(b.repo);
    if (pa !== pb) return pa - pb;
    return a.repo.localeCompare(b.repo);
  };
}

/** El primer request pendiente o en curso por `${repo}::${tag}` (los ordena
 *  el server desc; `history[0]` es el más nuevo). Sólo interesa uno vivo por
 *  tag — dos mount requests concurrentes al mismo tag es un race que el
 *  worker resuelve, la UI muestra el más reciente. */
function indexActiveRequests(
  history: readonly FeMountRequestRow[],
): Map<string, FeMountRequestRow> {
  const map = new Map<string, FeMountRequestRow>();
  for (const row of history) {
    if (row.status !== "pending" && row.status !== "running") continue;
    const key = feMatrixRowKey(row.repo, row.tag);
    if (!map.has(key)) map.set(key, row);
  }
  return map;
}

/** Última promoción registrada por `${repo}::${tag}` — `history` viene desc,
 *  la primera coincidencia es la última promoción de ese tag. */
function indexPromotions(
  history: readonly Promotion[],
): Map<string, Promotion> {
  const map = new Map<string, Promotion>();
  for (const promo of history) {
    const key = feMatrixRowKey(promo.repo, promo.tag);
    if (!map.has(key)) map.set(key, promo);
  }
  return map;
}
