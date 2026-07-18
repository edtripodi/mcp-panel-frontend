import { getLocalTimeZone, parseDate } from "@internationalized/date";

/** Convierte YYYY-MM-DD → ISO-8601 UTC anclado al inicio del día local.
 *  "" → "". Mismo criterio que `Profile/activity/recentActivityFilters.ts`
 *  para que el backend interprete el rango con el mismo offset TZ. */
export function ymdToIsoSince(ymd: string): string {
  if (!ymd) return "";
  try {
    return parseDate(ymd).toDate(getLocalTimeZone()).toISOString();
  } catch {
    return "";
  }
}

/** Convierte YYYY-MM-DD → ISO-8601 UTC anclado al final del día local
 *  (23:59:59.999). "" → "". */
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
