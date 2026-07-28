// Generador determinista para el dataset semilla.
//
// Determinista a propósito: el dataset tiene que verse igual en cada arranque
// (si no, cada F5 reordena tablas y cambia números, y comparar dos corridas se
// vuelve imposible). Lo único que se mueve entre sesiones es `NOW`, porque las
// fechas son relativas a "ahora" para que los listados no se vean vencidos.

/** mulberry32 — PRNG chico, rápido y estable entre navegadores. */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Instancia compartida por todos los seeds. Semilla fija. */
export const rng = makeRng(0x5eed1234);

export function int(min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

export function pick<T>(items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)];
}

/** N elementos distintos, en orden estable. */
export function sample<T>(items: readonly T[], n: number): T[] {
  const pool = [...items];
  const out: T[] = [];
  const take = Math.min(n, pool.length);
  for (let i = 0; i < take; i++) {
    out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  }
  return out;
}

export function chance(p: number): boolean {
  return rng() < p;
}

// ---- Tiempo --------------------------------------------------------------

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** Base temporal del dataset: el arranque de la app. */
export const NOW = Date.now();

/** ISO-8601 UTC desplazado desde `NOW`. Negativo = pasado. */
export function isoAt(offsetMs: number): string {
  return new Date(NOW + offsetMs).toISOString();
}

export function isoAgo(ms: number): string {
  return isoAt(-ms);
}

/** ISO random dentro de una ventana pasada de `maxDays`. */
export function isoAgoDays(minDays: number, maxDays: number): string {
  const days = minDays + rng() * (maxDays - minDays);
  return isoAgo(days * DAY);
}

/** `YYYY-MM-DD` de un offset en días respecto de hoy (UTC). */
export function dateOnly(offsetDays: number): string {
  return new Date(NOW + offsetDays * DAY).toISOString().slice(0, 10);
}

/** SHA hexadecimal de 40 chars, determinista. */
export function fakeSha(): string {
  const hex = "0123456789abcdef";
  let out = "";
  for (let i = 0; i < 40; i++) out += hex[Math.floor(rng() * 16)];
  return out;
}

// ---- Contadores de id ----------------------------------------------------

/** Secuencias de ids por entidad. Las mutations las usan para dar de alta
 *  filas nuevas sin chocar con los ids del seed. */
export function makeSeq(start: number): () => number {
  let n = start;
  return () => ++n;
}
