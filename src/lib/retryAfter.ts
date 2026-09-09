import type { AxiosError } from "axios";

/** Extrae los segundos de throttle de una respuesta 429 del MCP.
 *
 *  Prioridad de fuentes:
 *   1. `body.retry_after_s` (numérico) — el MCP lo emite en 429 de operativa
 *      BE con precisión de segundos (sprint 128, `/migrate | /restart | /exec`).
 *   2. Header `Retry-After` — puede ser numérico (segundos) o un HTTP date.
 *      Si es date, se calcula el delta contra `Date.now()` y se piso a 0.
 *
 *  Devuelve `null` cuando:
 *   - El error no es un 429.
 *   - Ninguna de las fuentes está presente o parseable.
 *  El caller usa `null` para no disparar el countdown (ver `useThrottleCountdown`).
 */
export function parseRetryAfter(err: AxiosError): number | null {
  const status = err.response?.status;
  if (status !== 429) return null;

  const data = err.response?.data;
  if (data && typeof data === "object") {
    const raw = (data as Record<string, unknown>).retry_after_s;
    if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
      return Math.ceil(raw);
    }
  }

  const header = err.response?.headers?.["retry-after"]
    ?? err.response?.headers?.["Retry-After"];
  if (typeof header === "string" && header.trim() !== "") {
    const asNum = Number(header);
    if (Number.isFinite(asNum) && asNum > 0) {
      return Math.ceil(asNum);
    }
    const asDate = Date.parse(header);
    if (Number.isFinite(asDate)) {
      const delta = Math.ceil((asDate - Date.now()) / 1000);
      return delta > 0 ? delta : null;
    }
  }

  return null;
}
