/** Helpers de fechas/duraciones para los jobs del pipeline. Formato ARG
 *  (UTC-3) para render; los ISO llegan en UTC. */

/** Segundos entre dos ISO-8601 (finished - started). Devuelve `null` si
 *  cualquiera de los dos falta o el parseo falla. */
export function durationSeconds(
  startedIso: string | null | undefined,
  finishedIso: string | null | undefined,
): number | null {
  if (!startedIso || !finishedIso) return null;
  const start = new Date(startedIso).getTime();
  const end = new Date(finishedIso).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
  return Math.round((end - start) / 1000);
}

/** Duración compacta para chips (`45s` / `12m 30s` / `2h 5m`). Fallback
 *  contextual si no hay dato. */
export function formatShortDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) {
    return "Duración desconocida";
  }
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins < 60) return secs ? `${mins}m ${secs}s` : `${mins}m`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins ? `${hours}h ${remMins}m` : `${hours}h`;
}
