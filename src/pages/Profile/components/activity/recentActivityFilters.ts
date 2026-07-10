import { getLocalTimeZone, parseDate } from "@internationalized/date";
import {
  ME_ACTIVITY_KIND_VALUES,
  type MeActivityKind,
} from "../../../../api/types";

// Serializer local para los filtros del feed "Actividad reciente" — se
// mantiene aislado de otros filtros del panel (Plans/Notes) usando el
// prefijo `feed_*` en la querystring. Convive con `view=actividad` en la
// misma URL sin colisiones.
//
// Contrato URL:
//   ?feed_kinds=progress,plan_event     CSV, sin valor = todos (default)
//   ?feed_since=<ISO-8601 UTC>          rango de creación desde
//   ?feed_until=<ISO-8601 UTC>          rango de creación hasta
//
// El SelectorRangoFechas trabaja YYYY-MM-DD, así que el card mantiene los
// helpers de conversión ISO ⇄ YMD acá para reusar entre `filtersFromUrl`
// y el input.

export interface RecentActivityFilters {
  kinds: MeActivityKind[];
  /** ISO-8601 UTC. "" = default del BE (últimos 7 días). */
  since: string;
  /** ISO-8601 UTC. "" = sin filtro (hasta ahora). */
  until: string;
}

export const EMPTY_RECENT_ACTIVITY_FILTERS: RecentActivityFilters = {
  kinds: [],
  since: "",
  until: "",
};

function readIsoUtc(raw: string | null): string {
  if (!raw) return "";
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}

export function recentActivityFiltersFromUrl(
  sp: URLSearchParams,
): RecentActivityFilters {
  const rawKinds = (sp.get("feed_kinds") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean) as MeActivityKind[];
  return {
    kinds: rawKinds.filter((k) => ME_ACTIVITY_KIND_VALUES.includes(k)),
    since: readIsoUtc(sp.get("feed_since")),
    until: readIsoUtc(sp.get("feed_until")),
  };
}

/** Aplica el patch al `URLSearchParams` de entrada (mutando una copia),
 *  omitiendo los keys en su default para no ensuciar la URL. Devuelve el
 *  URLSearchParams nuevo — el caller lo pasa a `setSp`. Diseñado para
 *  entrar en la forma funcional de `setSp((prev) => ...)` (regla §6). */
export function patchRecentActivityFiltersInUrl(
  prev: URLSearchParams,
  patch: Partial<RecentActivityFilters>,
): URLSearchParams {
  const next = new URLSearchParams(prev);
  if ("kinds" in patch) {
    if (patch.kinds && patch.kinds.length > 0) {
      next.set("feed_kinds", patch.kinds.join(","));
    } else {
      next.delete("feed_kinds");
    }
  }
  if ("since" in patch) {
    if (patch.since) next.set("feed_since", patch.since);
    else next.delete("feed_since");
  }
  if ("until" in patch) {
    if (patch.until) next.set("feed_until", patch.until);
    else next.delete("feed_until");
  }
  return next;
}

export function hasActiveRecentActivityFilters(
  f: RecentActivityFilters,
): boolean {
  return f.kinds.length > 0 || f.since !== "" || f.until !== "";
}

// ---- ISO ⇄ YYYY-MM-DD (para SelectorRangoFechas) --------------------
//
// `since` se ancla al inicio del día local; `until` al final (inclusivo).
// Mismo criterio que PlansFilters (isoToYmd / ymdToIsoSince / ymdToIsoUntil).

export function isoToYmd(iso: string): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

export function ymdToIsoSince(ymd: string): string {
  if (!ymd) return "";
  try {
    return parseDate(ymd).toDate(getLocalTimeZone()).toISOString();
  } catch {
    return "";
  }
}

export function ymdToIsoUntil(ymd: string): string {
  if (!ymd) return "";
  try {
    const d = parseDate(ymd).toDate(getLocalTimeZone());
    d.setHours(23, 59, 59, 999);
    return d.toISOString();
  } catch {
    return "";
  }
}
