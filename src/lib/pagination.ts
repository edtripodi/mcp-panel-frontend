/** Contrato canónico de paginación offset-based del management API
 *  (`{ items, page, page_size, total, total_pages, has_more }`). Lo comparten
 *  `/plans`, `/audit` y `/notes` (sprint-39 / FR #1636). Genérico sobre el
 *  tipo de item para reusarse en cualquier listado paginado. */
export interface PagedResponse<T> {
  items: T[];
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
  has_more: boolean;
}

type RawPagedResponse<T> =
  | T[]
  | {
    items?: T[];
    results?: T[];
    page?: number;
    page_size?: number;
    total?: number;
    total_pages?: number;
    has_more?: boolean;
    /** Fallback defensivo: endpoints legacy que todavía devuelven cursor
     *  (o el modo array crudo de `/notes` sin `?page=`). Lo aceptamos para
     *  no romper aunque el consumidor pida el modo offset. */
    next_cursor?: string | null;
  };

/** Normaliza cualquier response de un listado paginado al shape offset.
 *  - Array crudo (o `?id=` de notes) → una sola página.
 *  - Shape envuelto → passthrough con defaults defensivos.
 *  Espeja `normalizePlansResponse` pero genérico sobre el item. */
export function normalizePaged<T>(raw: RawPagedResponse<T>): PagedResponse<T> {
  if (Array.isArray(raw)) {
    return {
      items: raw,
      page: 1,
      page_size: raw.length,
      total: raw.length,
      total_pages: 1,
      has_more: false,
    };
  }
  const items = raw.items ?? raw.results ?? [];
  return {
    items,
    page: raw.page ?? 1,
    page_size: raw.page_size ?? items.length,
    total: raw.total ?? items.length,
    total_pages: raw.total_pages ?? 1,
    has_more: raw.has_more ?? false,
  };
}
