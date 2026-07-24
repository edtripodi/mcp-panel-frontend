import type { TerminalId } from "../types/terminal";

/** Secuencia de IDs: `a`, `b`, ..., `z`, `aa`, `ab`, ..., `zz`. Determinístico
 *  y URL-corto. `nextTerminalId` respeta los IDs ya usados: **no recicla
 *  dentro de la misma sesión** (si cerraste `c`, el próximo es `d` aunque
 *  `c` esté libre). Al recargar la página el pool arranca de cero. */
export function nextTerminalId(existing: readonly TerminalId[]): TerminalId {
  const used = new Set(existing);
  // Recorremos la secuencia canónica hasta encontrar el primer ID que no esté
  // usado. En la práctica con techo 4 terminales el loop corta enseguida, pero
  // el techo teórico es 26 * 27 = 702 (a..z + aa..zz).
  for (const id of enumerateIds()) {
    if (!used.has(id)) return id;
  }
  // Fallback defensivo: pasado el techo teórico, usamos un timestamp corto.
  // No debería llegar acá con el techo real de 4.
  return `t${Date.now().toString(36)}`;
}

function* enumerateIds(): Generator<TerminalId> {
  const A = "a".charCodeAt(0);
  for (let i = 0; i < 26; i += 1) {
    yield String.fromCharCode(A + i);
  }
  for (let i = 0; i < 26; i += 1) {
    for (let j = 0; j < 26; j += 1) {
      yield String.fromCharCode(A + i) + String.fromCharCode(A + j);
    }
  }
}

/** Nombre default para el terminal en la posición `index` (1-based). Es un
 *  derivado: al mover un terminal cuyo nombre está vacío, el nombre efectivo
 *  se recalcula con el nuevo índice. Sólo se persiste en URL cuando el usuario
 *  lo edita a algo distinto del default. */
export function defaultTerminalName(index: number): string {
  return `Terminal ${index}`;
}
