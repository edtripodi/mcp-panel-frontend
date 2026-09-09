/** Convierte segundos a una expresión humana ("2d 4h", "45m", "12s").
 *  Para métricas de avg_time_to_*. */
export function formatDurationSeconds(s: number | null | undefined): string {
  if (s == null || !Number.isFinite(s) || s < 0) return "Sin datos";
  if (s < 60) return `${Math.round(s)}s`;
  const totalMinutes = Math.round(s / 60);
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const totalHours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (totalHours < 24) {
    return mins ? `${totalHours}h ${mins}m` : `${totalHours}h`;
  }
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  return hours ? `${days}d ${hours}h` : `${days}d`;
}

/** Formatea un monto en USD con 2 decimales. */
export function formatUsd(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `US$ ${value.toFixed(2)}`;
}
