/** Convierte un display-name en un slug seguro (kebab-case ASCII).
 *
 *  El slug es PK del team_role; se autoderiva del nombre para no obligar
 *  al admin a pensar en identificadores internos. */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .normalize("NFD")
    // Combining diacritical marks (U+0300..U+036F).
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
