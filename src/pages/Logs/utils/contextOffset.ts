// Offset temporal ("contexto") que se aplica al rango de la selección al
// invocar "aplicar rango a otro terminal". Se persiste global en
// localStorage: el default es user-wide, y el menú contextual permite
// editarlo inline — el próximo terminal que abra el menú lo leerá sin
// tener que salir a preferencias.

/** Unidades soportadas. `h` queda afuera: el offset es contexto local
 *  (segundos, algunos minutos); rangos más anchos se fijan en la barra
 *  de filtros del terminal. */
export type LogsOffsetUnit = "ms" | "s" | "m";

export interface LogsContextOffset {
  /** Milisegundos a restar del `since` de la selección. */
  beforeMs: number;
  /** Milisegundos a sumar al `until` de la selección. */
  afterMs: number;
  /** Cuando `true`, tipear en un lado replica al otro. */
  linked: boolean;
}

export const DEFAULT_LOGS_CONTEXT_OFFSET: LogsContextOffset = {
  beforeMs: 5000,
  afterMs: 5000,
  linked: true,
};

/** 10 minutos. Arriba de esto el offset deja de ser "contexto" alrededor
 *  de la selección y pasa a ser un filtro nuevo: el usuario debería fijar
 *  el rango en la barra del terminal. */
export const MAX_OFFSET_MS = 10 * 60 * 1000;

const STORAGE_KEY = "mcp-panel:logs:context-offset";

const UNIT_MS: Record<LogsOffsetUnit, number> = {
  ms: 1,
  s: 1000,
  m: 60 * 1000,
};

export function toMs(value: number, unit: LogsOffsetUnit): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.min(MAX_OFFSET_MS, Math.round(value * UNIT_MS[unit]));
}

/** Devuelve el par `{ value, unit }` más legible para un valor en ms.
 *  60000 → `{ 1, "m" }`; 5000 → `{ 5, "s" }`; 500 → `{ 500, "ms" }`. */
export function bestFitUnit(ms: number): { value: number; unit: LogsOffsetUnit } {
  if (ms <= 0) return { value: 0, unit: "s" };
  if (ms % 60000 === 0) return { value: ms / 60000, unit: "m" };
  if (ms % 1000 === 0) return { value: ms / 1000, unit: "s" };
  return { value: ms, unit: "ms" };
}

/** Formato compacto para chips y previews: `"5s"`, `"500ms"`, `"0"`. */
export function formatOffsetSide(ms: number): string {
  if (ms <= 0) return "0";
  const { value, unit } = bestFitUnit(ms);
  return `${value}${unit}`;
}

function sanitizeMs(n: unknown, fallback: number): number {
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0) return fallback;
  return Math.min(n, MAX_OFFSET_MS);
}

export function readContextOffset(): LogsContextOffset {
  if (typeof window === "undefined") return DEFAULT_LOGS_CONTEXT_OFFSET;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_LOGS_CONTEXT_OFFSET;
    const parsed = JSON.parse(raw) as Partial<LogsContextOffset>;
    return {
      beforeMs: sanitizeMs(parsed.beforeMs, DEFAULT_LOGS_CONTEXT_OFFSET.beforeMs),
      afterMs: sanitizeMs(parsed.afterMs, DEFAULT_LOGS_CONTEXT_OFFSET.afterMs),
      linked:
        typeof parsed.linked === "boolean"
          ? parsed.linked
          : DEFAULT_LOGS_CONTEXT_OFFSET.linked,
    };
  } catch {
    return DEFAULT_LOGS_CONTEXT_OFFSET;
  }
}

export function writeContextOffset(o: LogsContextOffset): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(o));
  } catch {
    // localStorage lleno / bloqueado: perder la persistencia no rompe la
    // sesión actual — el offset sigue vigente hasta que se cierre el tab.
  }
}

/** Ensancha un par de ISOs con offsets en ms. Strings vacíos se dejan
 *  vacíos: no hay a qué sumarle y el server los interpreta como "sin
 *  cota" en ese lado. Ts inválido no debería llegar acá (viene de una
 *  línea del feed), pero por defensa preserva el input original. */
export function applyContextOffset(
  sinceIso: string,
  untilIso: string,
  offset: LogsContextOffset,
): { since: string; until: string } {
  const shifted = (iso: string, deltaMs: number): string => {
    if (!iso || deltaMs === 0) return iso;
    const ms = Date.parse(iso);
    if (Number.isNaN(ms)) return iso;
    return new Date(ms + deltaMs).toISOString();
  };
  return {
    since: shifted(sinceIso, -offset.beforeMs),
    until: shifted(untilIso, offset.afterMs),
  };
}

/** Presets rápidos del menú. Aplican a ambos lados por igual — la
 *  intención es "±5s alrededor". Para asimetría, editar los inputs. */
export const OFFSET_PRESETS: readonly { ms: number; label: string }[] = [
  { ms: 0, label: "0" },
  { ms: 5000, label: "5s" },
  { ms: 30000, label: "30s" },
  { ms: 60000, label: "1m" },
];
