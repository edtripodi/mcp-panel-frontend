import type { HostToken } from "../../../../api/types";

/** Umbral en días para considerar "vence pronto" — dispara el chip warning
 *  en la columna "Estado" de la tabla y anticipa el UX de renovación. */
export const EXPIRING_SOON_THRESHOLD_DAYS = 14;

/** Formato es-AR consistente con el resto del panel (mismo pattern que
 *  `RegistryTokensSection.formatDate`). `Nunca` es el copy que se muestra
 *  cuando el field vale `null` — para `last_used_at`, "Nunca" comunica
 *  "el token existe pero ninguna máquina se conectó todavía", que es la
 *  información que el dev necesita para decidir revocar. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "Nunca";
  try {
    return new Date(iso).toLocaleString("es-AR", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return "Fecha no disponible";
  }
}

/** Días calendario entre `now` y `expires_at`. Positivo si el token todavía
 *  no venció, cero o negativo si ya venció. Redondeo hacia arriba para que
 *  "queda menos de 1 día" cuente como 1 (evita mostrar "Vence en 0d" con el
 *  token aún vivo). Devuelve `NaN` si el ISO es inválido — el consumer
 *  degrada a "sin dato". */
export function expiresInDays(expiresAt: string, now: Date = new Date()): number {
  const exp = Date.parse(expiresAt);
  if (Number.isNaN(exp)) return Number.NaN;
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.ceil((exp - now.getTime()) / msPerDay);
}

/** Etiqueta compacta para la columna "Estado" de la tabla. Prioridad:
 *  vencido > vence pronto > sin usar > OK. Los `color` mapean a tokens
 *  semánticos de HeroUI (no hex, no gray-*). */
export type ExpiryColor = "success" | "warning" | "danger" | "default";

export interface ExpiryLabel {
  text: string;
  color: ExpiryColor;
  /** true cuando el badge debe destacarse (dispara variant="flat" en el
   *  chip). Los estados neutrales quedan como "solid" mudo. */
  emphasize: boolean;
}

export function expiryLabel(
  token: HostToken,
  now: Date = new Date(),
): ExpiryLabel {
  if (token.expired) {
    return { text: "Vencido", color: "danger", emphasize: true };
  }
  const days = expiresInDays(token.expires_at, now);
  if (Number.isNaN(days)) {
    return { text: "Sin dato", color: "default", emphasize: false };
  }
  if (days <= EXPIRING_SOON_THRESHOLD_DAYS) {
    return {
      text: days <= 1 ? "Vence hoy" : `Vence en ${days}d`,
      color: "warning",
      emphasize: true,
    };
  }
  return { text: `${days}d restantes`, color: "success", emphasize: false };
}

/** Chip complementario para tokens que existen pero no se usaron nunca —
 *  se renderiza al lado del `expiryLabel`, no lo reemplaza. */
export function isUnused(token: HostToken): boolean {
  return token.last_used_at == null;
}

/** Cuenta los tokens que ocupan cupo contra `max_per_dev`. Los `expired`
 *  siguen en la lista pero **no ocupan cupo** — regla dura del contrato
 *  BE (docstring del endpoint 3399). El botón "Emitir" y el chip "Llegaste
 *  al tope" ambos leen esta cuenta, no `tokens.length`. */
export function liveTokenCount(tokens: HostToken[]): number {
  return tokens.reduce((acc, t) => (t.expired ? acc : acc + 1), 0);
}
