import type { LogEnv } from "../../../api/types";
import type { LogsFiltersState, SourceSelection } from "../types/filters";
import type { LogLineVM } from "../types/logLine";
import { effectiveLevels, normalizeLogLevel } from "./levelMeta";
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
  envs: readonly LogEnv[],
): boolean {
  if (selection.length === 0) return envs.includes(line.env);
  return selection.some((key) => {
    const parsed = parseLogKey(key);
    if (!parsed) return false;
    if (parsed.env !== line.env) return false;
    if (parsed.slug !== "*" && parsed.slug !== line.service) return false;
    return parsed.component === "*" || parsed.component === line.component;
  });
}

/** `includeDebug` es la única puerta por la que DEBUG entra al feed: el bus
 *  **sí** lo manda (el histórico no lo tiene), así que sin este filtro el tail
 *  en vivo del sandbox es 99% `daphne.http_protocol`. Ver `effectiveLevels`. */
export function matchesLiveFilters(
  line: LogLineVM,
  filters: LogsFiltersState,
  includeDebug = false,
): boolean {
  const levels = effectiveLevels(filters.levels, includeDebug);
  if (levels.length > 0) {
    const level = normalizeLogLevel(line.level) ?? line.level.toUpperCase();
    if (!levels.includes(level)) return false;
  }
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
