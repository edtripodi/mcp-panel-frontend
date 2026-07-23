import type { LogLine, ResponseBuscarLogs } from "../../../api/types";
import { logLineId, toLogLineVM, type LogLineVM } from "../types/logLine";

/** Compara timestamps por valor, no por string: el histórico devuelve
 *  `+00:00` y el WS `Z`, así que un `localeCompare` ordenaría mal la
 *  juntura. Empate → se conserva el orden de entrada (sort estable). */
export function compareLogTs(a: string, b: string): number {
  const ta = Date.parse(a);
  const tb = Date.parse(b);
  if (Number.isNaN(ta) || Number.isNaN(tb)) return a < b ? -1 : a > b ? 1 : 0;
  return ta - tb;
}

/** Junta las respuestas de los N targets del histórico en una sola lista
 *  ascendente (la consola se lee de arriba hacia abajo). Cada target vino
 *  filtrado server-side y ordenado `ts DESC`; acá se mezcla, se corta a
 *  `limit` quedándose con las MÁS RECIENTES, y recién ahí se invierte. */
export function mergeHistoryPages(
  pages: readonly (ResponseBuscarLogs | null | undefined)[],
  limit: number,
): LogLineVM[] {
  const all: LogLine[] = pages.flatMap((p) => p?.logs ?? []).filter(Boolean);
  const seen = new Set<string>();
  const deduped: LogLine[] = [];
  for (const line of all) {
    const id = logLineId(line);
    if (seen.has(id)) continue;
    seen.add(id);
    deduped.push(line);
  }
  deduped.sort((a, b) => compareLogTs(b.ts, a.ts));
  return deduped
    .slice(0, limit)
    .reverse()
    .map((l) => toLogLineVM(l, "history"));
}

/** Backfill ++ live. El pub/sub no tiene historia, así que el backfill se
 *  pide ANTES de enganchar el WS y el solape se resuelve con dedup por
 *  identidad — no con una ventana temporal frágil. El cap del ring corta por
 *  el lado viejo. */
export function mergeBackfillAndLive(
  backfill: readonly LogLineVM[],
  live: readonly LogLineVM[],
  cap: number,
): LogLineVM[] {
  const seen = new Set(backfill.map((l) => l.id));
  const merged = [...backfill];
  for (const line of live) {
    if (seen.has(line.id)) continue;
    seen.add(line.id);
    merged.push(line);
  }
  merged.sort((a, b) => compareLogTs(a.ts, b.ts));
  return merged.length > cap ? merged.slice(merged.length - cap) : merged;
}
