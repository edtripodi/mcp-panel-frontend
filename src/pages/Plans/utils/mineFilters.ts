import type { PlanLite, PlanPriority } from "../../../api/types";
import { FINALIZED_STATUSES } from "../types/filters";

// Helpers de los views "mis-*" y del contador de urgentes/vencidos.
// Se moviéron acá desde `PlansTable.tsx` para que `usePlansTabCounters`
// pueda calcular los mismos subsets sin importar de un componente.

/** Cap del `page_size` al pedir `mine_only=true` para operar client-side.
 *  200 es el clamp del endpoint; con menos podríamos perder items urgentes
 *  detrás de un bloque grande de plans finalizados en el sort id-desc. */
export const MINE_LIMIT = 200;

/** Ventana de "próximo a vencer" para `mine_urgent`. */
export const URGENCY_DEADLINE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export const URGENT_PRIORITY_RANK: Record<PlanPriority, number> = {
  critical: 3, high: 2, med: 1, low: 0,
};

export const URGENT_PRIORITIES: ReadonlySet<PlanPriority> = new Set<PlanPriority>([
  "high", "critical",
]);

/** Anota `overdue` para todo plan no finalizado con deadline pasado. No
 *  filtra ni ordena — la criba por urgente / vencido va en cada view. */
export function annotateOverdue(items: PlanLite[]): PlanLite[] {
  const now = Date.now();
  return items.map((p) => ({
    ...p,
    overdue: p.overdue ?? (
      p.deadline_at != null
      && !FINALIZED_STATUSES.has(p.status)
      && new Date(p.deadline_at).getTime() < now
    ),
  }));
}

/** Comparator común para los views "mis-*": deadline asc (más cerca primero),
 *  empate por priority desc. Items sin deadline van al final. */
export function deadlineThenPriorityCmp(a: PlanLite, b: PlanLite): number {
  const da = a.deadline_at ? new Date(a.deadline_at).getTime() : Infinity;
  const db = b.deadline_at ? new Date(b.deadline_at).getTime() : Infinity;
  if (da !== db) return da - db;
  const ra = a.priority ? URGENT_PRIORITY_RANK[a.priority] : -1;
  const rb = b.priority ? URGENT_PRIORITY_RANK[b.priority] : -1;
  return rb - ra;
}

/** Mis urgentes: no finalizado, NO vencido todavía, deadline en ≤7d Y
 *  priority high/critical. */
export function filterUrgent(items: PlanLite[]): PlanLite[] {
  const now = Date.now();
  const cutoff = now + URGENCY_DEADLINE_WINDOW_MS;
  return items
    .filter((p) => {
      if (FINALIZED_STATUSES.has(p.status)) return false;
      if (p.overdue) return false;
      if (!p.deadline_at) return false;
      if (!p.priority || !URGENT_PRIORITIES.has(p.priority)) return false;
      const dl = new Date(p.deadline_at).getTime();
      return dl >= now && dl <= cutoff;
    })
    .sort(deadlineThenPriorityCmp);
}

/** Mis vencidos: no finalizado y deadline ya pasó. */
export function filterOverdueMine(items: PlanLite[]): PlanLite[] {
  return items
    .filter((p) => !FINALIZED_STATUSES.has(p.status) && Boolean(p.overdue))
    .sort(deadlineThenPriorityCmp);
}
