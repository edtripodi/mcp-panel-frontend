// Format Argentina-TZ (UTC-3) para mostrar deadlines.
// Convención de equipo: timestamps internos en UTC, render al usuario en ARG.
// Fallback contextual cuando no hay deadline (CLAUDE.md regla 14).

export function formatDeadline(iso: string | null): string {
  if (!iso) return "Sin fecha límite";
  return new Date(iso).toLocaleString("es-AR", {
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit",
    timeZone: "America/Argentina/Buenos_Aires",
  });
}
