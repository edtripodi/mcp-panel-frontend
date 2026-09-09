import type { IdeaLite } from "../../../api/types";

/** Ordena ideas por `created_at` desc (más nuevas primero). Nulls al final.
 *  El server actualmente ordena por prioridad desc → created_at desc; este
 *  sort client-side re-ordena la página visible para forzar "nuevas primero"
 *  siempre. Ver bug MCP correspondiente para alinear el orden server-side. */
export function sortByCreatedAtDesc<T extends Pick<IdeaLite, "created_at">>(
  items: readonly T[],
): T[] {
  return [...items].sort((a, b) => {
    if (!a.created_at && !b.created_at) return 0;
    if (!a.created_at) return 1;
    if (!b.created_at) return -1;
    return b.created_at.localeCompare(a.created_at);
  });
}
