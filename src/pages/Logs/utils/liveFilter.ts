import type { LogsFiltersState, SourceSelection } from "../types/filters";
import type { LogLineVM } from "../types/logLine";
import { normalizeLogLevel } from "./levelMeta";
import { parseLogKey } from "./serializeFilters";

// Filtro client-side autorizado: el WS sólo filtra por topic; nivel/q/regex
// se aplican al buffer live.
//
// El histórico sigue filtrando 100% server-side. Acá no hay alternativa: el
// bus separa por canal `logs.<env>.<service>.<component>` y nada más, así
// que o se filtra en el cliente o el usuario ve un stream que no pidió.
// Decisión 7 del plan #2231.

/** Cache del regex compilado: recompilar por línea a 27 ev/s es caro, y un
 *  patrón inválido no debe reventar el render (el error del server ya se
 *  muestra con `ApiErrorMessage`). */
let cachedPattern = "";
let cachedRegex: RegExp | null = null;

function regexFor(pattern: string): RegExp | null {
  if (pattern === cachedPattern) return cachedRegex;
  cachedPattern = pattern;
  try {
    cachedRegex = new RegExp(pattern, "i");
  } catch {
    cachedRegex = null;
  }
  return cachedRegex;
}

/** ¿La línea pertenece a alguna de las fuentes seleccionadas?
 *
 *  Hace falta porque el buffer del vivo sobrevive a los cambios de
 *  selección: en vez de vaciarlo (y perder lo que ya llegó), se deriva en
 *  render qué sigue siendo visible. Comparar contra los keys del catálogo
 *  no es armar un topic — acá no se manda nada al server. */
export function matchesSelection(
  line: LogLineVM,
  selection: SourceSelection,
): boolean {
  // Sin selección no entra nada: desde el #2250 vacío es "todavía no
  // elegiste", no "todo el entorno". Ya no hace falta el juego de entornos
  // por separado — cada key del catálogo trae el suyo (`logs.<env>.…`).
  if (selection.length === 0) return false;
  return selection.some((key) => {
    const parsed = parseLogKey(key);
    if (!parsed) return false;
    if (parsed.env !== line.env) return false;
    if (parsed.slug !== "*" && parsed.slug !== line.service) return false;
    return parsed.component === "*" || parsed.component === line.component;
  });
}

/** El filtro de nivel del vivo es literal: pasa lo que esté marcado en el
 *  terminal. **Sin niveles marcados no pasa nada** — el bus manda DEBUG (el
 *  histórico no lo tiene) y quien destildó todo pidió no ver líneas, no verlas
 *  todas. */
export function matchesLiveFilters(
  line: LogLineVM,
  filters: LogsFiltersState,
): boolean {
  if (filters.levels.length === 0) return false;
  const level = normalizeLogLevel(line.level) ?? line.level.toUpperCase();
  if (!filters.levels.includes(level)) return false;
  if (filters.logger && !(line.logger ?? "").includes(filters.logger)) {
    return false;
  }
  if (
    filters.q &&
    !line.msg.toLowerCase().includes(filters.q.toLowerCase())
  ) {
    return false;
  }
  if (filters.regex) {
    const re = regexFor(filters.regex);
    // Patrón inválido ⇒ no se filtra. El POSIX del server y el de JS no son
    // el mismo dialecto; preferimos mostrar de más antes que esconder.
    if (re && !re.test(line.msg)) return false;
  }
  return true;
}
