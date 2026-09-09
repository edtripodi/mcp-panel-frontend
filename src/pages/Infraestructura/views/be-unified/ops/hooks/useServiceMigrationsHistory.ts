import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getServiceMigrationsHistory } from "../../../../../../api/managementClient";

export const MIGRATIONS_HISTORY_PAGE_SIZE = 50;

/** Historial paginado de snapshots detect/apply de un backend. TQ v5 usa
 *  `placeholderData: keepPreviousData` para que al cambiar de página el
 *  contenido no se vuelva undefined (evita el "flash" en el paginador). */
export function useServiceMigrationsHistory(
  slug: string,
  page: number,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["getServiceMigrationsHistory", slug, page],
    queryFn: () =>
      getServiceMigrationsHistory(slug, {
        limit: MIGRATIONS_HISTORY_PAGE_SIZE,
        offset: page * MIGRATIONS_HISTORY_PAGE_SIZE,
      }),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}
