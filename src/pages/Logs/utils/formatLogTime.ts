// Hora en ART (UTC-3) para el usuario, comparaciones en UTC. El
// `formatDateTime` general del panel llega hasta el minuto — insuficiente
// para una consola donde el orden de dos líneas del mismo segundo importa.

const TIME_FORMATTER = new Intl.DateTimeFormat("es-AR", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
  timeZone: "America/Argentina/Buenos_Aires",
});

const DATE_FORMATTER = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "America/Argentina/Buenos_Aires",
});

const FULL_FORMATTER = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
  timeZone: "America/Argentina/Buenos_Aires",
});

/** `HH:mm:ss.SSS` en ART. Los milisegundos se agregan a mano: son idénticos
 *  en cualquier zona horaria y `fractionalSecondDigits` no está en todos los
 *  runtimes que nos importan. */
export function formatLogTime(iso: string | null | undefined): string {
  if (!iso) return "sin hora";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "hora inválida";
  const ms = String(d.getMilliseconds()).padStart(3, "0");
  return `${TIME_FORMATTER.format(d)}.${ms}`;
}

/** `dd/mm` en ART — separadores de día del feed. */
export function formatLogDay(iso: string | null | undefined): string {
  if (!iso) return "sin fecha";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "fecha inválida";
  return DATE_FORMATTER.format(d);
}

/** `dd/mm/yyyy HH:mm:ss.SSS` en ART — detalle de línea y tooltips. */
export function formatLogTimestamp(iso: string | null | undefined): string {
  if (!iso) return "sin hora";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "hora inválida";
  const ms = String(d.getMilliseconds()).padStart(3, "0");
  return `${FULL_FORMATTER.format(d)}.${ms}`;
}
