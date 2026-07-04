/** Formatea `expires_in_sec` a un string humano corto.
 *
 *  Ejemplos:
 *    45   → "45s"
 *    124  → "2m 04s"
 *    3720 → "1h 02m"
 *    0    → "Expirado"
 *    null → "Sin lease activo"
 */
export function formatLeaseTtl(secondsRaw: number | null | undefined): string {
  if (secondsRaw == null) return "Sin lease activo";
  const seconds = Math.max(0, Math.floor(secondsRaw));
  if (seconds <= 0) return "Expirado";
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}m ${s.toString().padStart(2, "0")}s`;
  }
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${h}h ${m.toString().padStart(2, "0")}m`;
}
