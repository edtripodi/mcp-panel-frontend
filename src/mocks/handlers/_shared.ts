// Helpers compartidos por los handlers: paginación con el envelope canónico
// del management API y utilidades de filtrado que se repiten en varios
// listados.

import type { PagedResponse } from "../../lib/pagination";
import { qNum, qStr, type MockRequest } from "../http";

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;

export interface PageOpts {
  defaultSize?: number;
  maxSize?: number;
}

/** Corta un array al envelope offset `{items, page, page_size, total,
 *  total_pages, has_more}` leyendo `?page=` y `?page_size=` del request. */
export function paginate<T>(
  all: T[],
  req: MockRequest,
  opts: PageOpts = {},
): PagedResponse<T> {
  const defaultSize = opts.defaultSize ?? DEFAULT_PAGE_SIZE;
  const maxSize = opts.maxSize ?? MAX_PAGE_SIZE;
  const page = Math.max(1, qNum(req, "page") ?? 1);
  const requested = qNum(req, "page_size") ?? qNum(req, "limit") ?? defaultSize;
  const pageSize = Math.min(Math.max(1, requested), maxSize);

  const total = all.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = (page - 1) * pageSize;
  const items = all.slice(start, start + pageSize);

  return {
    items,
    page,
    page_size: pageSize,
    total,
    total_pages: totalPages,
    has_more: start + items.length < total,
  };
}

/** Envelope con alias legacy: varios listados del pipeline emiten a la vez
 *  la clave vieja (`triage_jobs`, `design_jobs`, …) y la canónica. */
export function pagedWithAlias<T>(
  paged: PagedResponse<T>,
  aliasKey: string,
): Record<string, unknown> {
  return {
    [aliasKey]: paged.items,
    count: paged.total,
    ...paged,
  };
}

/** Substring case-insensitive, tolerante a null. */
export function matches(haystack: string | null | undefined, needle: string): boolean {
  if (!needle) return true;
  return (haystack ?? "").toLowerCase().includes(needle.toLowerCase());
}

/** Filtro por rango ISO sobre un campo de fecha. */
export function inRange(
  value: string | null | undefined,
  since: string | undefined,
  until: string | undefined,
): boolean {
  if (!since && !until) return true;
  if (!value) return false;
  const t = Date.parse(value);
  if (since && t < Date.parse(since)) return false;
  if (until && t > Date.parse(until)) return false;
  return true;
}

/** Lee `?since=`/`?until=` con nombres alternativos. */
export function readRange(
  req: MockRequest,
  sinceKey: string,
  untilKey: string,
): { since: string | undefined; until: string | undefined } {
  return { since: qStr(req, sinceKey), until: qStr(req, untilKey) };
}

/** Orden descendente por campo ISO. */
export function byDateDesc<T>(getter: (item: T) => string | null | undefined) {
  return (a: T, b: T): number => (getter(b) ?? "").localeCompare(getter(a) ?? "");
}

/** Orden ascendente por campo ISO. */
export function byDateAsc<T>(getter: (item: T) => string | null | undefined) {
  return (a: T, b: T): number => (getter(a) ?? "").localeCompare(getter(b) ?? "");
}
