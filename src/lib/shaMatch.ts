/** Comparación de SHAs de git que llegan con longitudes distintas.
 *
 *  El panel BE cruza tres fuentes que NO coinciden en formato:
 *   - `git.head_sha` / `MountCommit.sha` — 40 chars (SHA completo).
 *   - `build.result.sha` — **7 chars** (short SHA que emite el builder).
 *   - `build.result.built_from_sha` — 40 chars cuando el label OCI llega
 *     (FR #2165); hoy `null` en el 100% de los builds reales.
 *
 *  Comparar por igualdad estricta entre esas fuentes nunca matchea: era el
 *  bug del join del modelo de capas (columna "Origen" siempre "sin match",
 *  badge "corre en Sandbox" nunca prendido, `runningCommit` siempre null).
 *  Mismo criterio que `computeBeDriftState` de `BeDriftChip`, que ya
 *  comparaba por prefijo en ambos sentidos. */

/** Longitud mínima para considerar un prefijo significativo. Por debajo de
 *  7 chars el prefijo matchearía commits ajenos (git mismo usa 7 como short
 *  default y aborta con ambigüedad más corta). */
export const MIN_SHA_PREFIX = 7;

/** `true` cuando `a` y `b` pueden ser el mismo commit: uno es prefijo del
 *  otro (en cualquier dirección) y el más corto llega a `MIN_SHA_PREFIX`.
 *  Case-insensitive. `null`/vacío/demasiado corto nunca matchea. */
export function shaMatches(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  if (!a || !b) return false;
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  if (Math.min(x.length, y.length) < MIN_SHA_PREFIX) return false;
  return x.startsWith(y) || y.startsWith(x);
}

/** Clave normalizada para indexar SHAs en un `Map` mezclando cortos y
 *  largos: los primeros `MIN_SHA_PREFIX` chars en minúscula. Permite lookup
 *  O(1) en vez de escanear con `shaMatches`.
 *
 *  ⚠ Devuelve `null` para SHAs más cortos que el mínimo — el caller decide
 *  qué hacer con lo que no se puede indexar (típicamente: tratarlo como
 *  "sin origen conocido"), en vez de meter una clave que colisione. */
export function shaKey(sha: string | null | undefined): string | null {
  if (!sha) return null;
  if (sha.length < MIN_SHA_PREFIX) return null;
  return sha.slice(0, MIN_SHA_PREFIX).toLowerCase();
}

/** `true` cuando la string tiene forma de SHA de git (hex, 7-40 chars).
 *  Se usa para decidir si un `build.git_ref` es un commit puntual (el 🔨
 *  "buildear ESTE commit" manda el SHA como ref) o un branch/tag/alias
 *  (`main`, `latest`, `v1.2.3`). Sin esto, un build `pending` — que todavía
 *  no tiene `result` — no se puede atribuir a su fila de commit. */
export function looksLikeSha(ref: string | null | undefined): boolean {
  if (!ref) return false;
  return /^[0-9a-f]{7,40}$/i.test(ref);
}
