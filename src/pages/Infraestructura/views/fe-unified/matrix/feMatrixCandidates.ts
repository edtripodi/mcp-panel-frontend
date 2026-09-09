import type { RegistryImage } from "../../../../../api/types";
import {
  feMatrixGroupKey,
  type FeImageMatrix,
  type FeImageRow,
} from "../../../types/feImageMatrix";

/** Secciones que el panel abre solo al entrar: los repos que corren algo (en
 *  sbx o en prod). Espejo del `defaultOpenSectionKeys` del BE. Si nada corre
 *  en ningún lado, cae al primer repo con imágenes. */
export function defaultOpenSectionKeys(matrix: FeImageMatrix): Set<string> {
  const keys = new Set<string>();
  for (const group of matrix.groups) {
    if (group.rows.length === 0) continue;
    if (group.rows.some((r) => r.sbx.isMounted || r.prod.isCurrent)) {
      keys.add(feMatrixGroupKey(group));
    }
  }
  if (keys.size === 0) {
    const first = matrix.groups.find((g) => g.rows.length > 0);
    if (first) keys.add(feMatrixGroupKey(first));
  }
  return keys;
}

/** Resumen que la cabecera de un repo colapsado tiene que seguir contando —
 *  las dos preguntas que el panel existe para responder (dónde corre) más el
 *  total de imágenes. */
export function summarizeGroup(rows: readonly FeImageRow[]): {
  runsInSbx: boolean;
  runsInProd: boolean;
  imageCount: number;
} {
  let runsInSbx = false;
  let runsInProd = false;
  for (const row of rows) {
    if (row.sbx.isMounted) runsInSbx = true;
    if (row.prod.isCurrent) runsInProd = true;
  }
  return { runsInSbx, runsInProd, imageCount: rows.length };
}

/** La imagen más nueva por `pushed_at` que todavía NO corre en sandbox. Es el
 *  "paso natural siguiente" del panel — la fila que el user va a querer
 *  montar. Puede coincidir con `findPromoteCandidateKey` (mismo tag). */
export function findMountCandidateKey(matrix: FeImageMatrix): string | null {
  let bestKey: string | null = null;
  let bestAt: string | null = null;
  for (const group of matrix.groups) {
    for (const row of group.rows) {
      if (row.sbx.isMounted) continue;
      if (!row.image.pushed_at) continue;
      if (!bestAt || row.image.pushed_at > bestAt) {
        bestAt = row.image.pushed_at;
        bestKey = row.key;
      }
    }
  }
  return bestKey;
}

/** La imagen que corre en sbx y todavía no está en prod — candidato natural
 *  para promover. Recorre en orden de repos: hay a lo sumo uno porque
 *  `sbx.isMounted` es único por FP. */
export function findPromoteCandidateKey(matrix: FeImageMatrix): string | null {
  for (const group of matrix.groups) {
    for (const row of group.rows) {
      if (row.sbx.isMounted && !row.prod.isCurrent) {
        return row.key;
      }
    }
  }
  return null;
}

/** Tag de la imagen más reciente por `pushed_at` (las imágenes sin fecha se
 *  ignoran). Extraído de `SbxFeDetailPanel` y `ProdFeDetailPanel` — vive
 *  acá una vez y de acá lo consume la matriz. */
export function newestTagByPushedAt(
  images: readonly RegistryImage[],
): string | null {
  let best: RegistryImage | null = null;
  for (const img of images) {
    if (!img.pushed_at) continue;
    if (!best || (best.pushed_at && img.pushed_at > best.pushed_at)) best = img;
  }
  return best?.tag ?? null;
}
