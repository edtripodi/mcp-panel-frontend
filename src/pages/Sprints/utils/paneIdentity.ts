import type { PaneId } from "../types/pane";

/** Secuencia canónica: `a`..`z`, `aa`..`zz`. Determinística y URL-corta.
 *  No recicla IDs dentro de la misma sesión (si cerrás `c`, el próximo es
 *  `d` aunque `c` esté libre) — al recargar la página el pool arranca de
 *  cero. */
export function nextPaneId(existing: readonly PaneId[]): PaneId {
  const used = new Set(existing);
  for (const id of enumerateIds()) {
    if (!used.has(id)) return id;
  }
  return `p${Date.now().toString(36)}`;
}

function* enumerateIds(): Generator<PaneId> {
  const A = "a".charCodeAt(0);
  for (let i = 0; i < 26; i += 1) yield String.fromCharCode(A + i);
  for (let i = 0; i < 26; i += 1) {
    for (let j = 0; j < 26; j += 1) {
      yield String.fromCharCode(A + i) + String.fromCharCode(A + j);
    }
  }
}

/** Nombre default para el pane en la posición `index` (1-based). Derivado: al
 *  mover un pane cuyo nombre está vacío, el nombre efectivo se recalcula. */
export function defaultPaneName(index: number): string {
  return `Sprints ${index}`;
}
