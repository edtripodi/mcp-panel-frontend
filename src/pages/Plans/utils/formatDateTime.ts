// Formatos de fecha/hora consistentes con la convención del equipo:
// timestamps internos en UTC, render al usuario en ARG (UTC-3).

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit", month: "2-digit", year: "numeric",
  hour: "2-digit", minute: "2-digit",
  timeZone: "America/Argentina/Buenos_Aires",
});

const DATE_FORMATTER = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit", month: "2-digit", year: "numeric",
  timeZone: "America/Argentina/Buenos_Aires",
});

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "Fecha no disponible";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Fecha inválida";
  return DATE_TIME_FORMATTER.format(d);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "Fecha no disponible";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Fecha inválida";
  return DATE_FORMATTER.format(d);
}

/** Formatea segundos como `Xh Ym` legible. */
export function formatDurationSeconds(s: number | null | undefined): string {
  if (s == null || !Number.isFinite(s) || s <= 0) return "Sin tiempo registrado";
  const hours = Math.floor(s / 3600);
  const mins = Math.round((s % 3600) / 60);
  if (hours === 0) return `${mins}m`;
  return `${hours}h ${mins}m`;
}
