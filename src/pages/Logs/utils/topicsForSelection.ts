import type { LogEnv } from "../../../api/types";
import type { SourceSelection } from "../types/filters";
import { parseLogKey } from "./serializeFilters";
import { envWildcard } from "./sourceSelection";

/** Techo del contrato: 50 topics por conexión. */
export const MAX_WS_TOPICS = 50;

/** El server valida cada topic contra este patrón antes de aceptarlo. Lo
 *  aplicamos del lado cliente para no ganarnos un cierre 4400 por un key
 *  raro del catálogo. */
const TOPIC_RE = /^[a-zA-Z0-9_.\-*]{1,128}$/;

export interface TopicsPlan {
  topics: string[];
  /** Se subió de granularidad (componentes → slug → entorno) para entrar en
   *  el techo. */
  collapsed: boolean;
  /** Topics que quedaron afuera del corte. > 0 ⇒ hay que decirlo en la UI. */
  dropped: number;
}

/** Selección del árbol → topics del `subscribe`.
 *
 *  Los keys salen del catálogo tal cual (`log_key` / `log_key_pattern`): si
 *  el formato del topic cambia server-side, el FE no se entera y sigue
 *  andando. Lo único que arma el cliente es el comodín de entorno, que el
 *  propio contrato documenta (`logs.prod.*.*`).
 *
 *  Selección vacía = todo el entorno filtrado, que es lo mismo que muestra
 *  el histórico sin `service`. */
export function topicsForSelection(
  selection: SourceSelection,
  envs: readonly LogEnv[],
): TopicsPlan {
  const raw =
    selection.length === 0 ? envs.map(envWildcard) : [...new Set(selection)];

  const valid = raw.filter((t) => TOPIC_RE.test(t));

  if (valid.length <= MAX_WS_TOPICS) {
    return { topics: valid, collapsed: false, dropped: 0 };
  }

  // Primer colapso: cada componente suelto sube al glob de su slug.
  const bySlug = new Set<string>();
  for (const key of valid) {
    const parsed = parseLogKey(key);
    if (!parsed) continue;
    bySlug.add(
      parsed.slug === "*"
        ? key
        : `logs.${parsed.env}.${parsed.slug}.*`,
    );
  }
  const collapsedSlugs = [...bySlug];
  if (collapsedSlugs.length <= MAX_WS_TOPICS) {
    return { topics: collapsedSlugs, collapsed: true, dropped: 0 };
  }

  // Segundo colapso: todo el entorno en un solo topic. Trae de más, pero el
  // filtro por nivel/texto del buffer lo acota y es preferible a perder
  // fuentes en silencio.
  const byEnv = new Set<string>();
  for (const key of collapsedSlugs) {
    const parsed = parseLogKey(key);
    if (parsed) byEnv.add(envWildcard(parsed.env as LogEnv));
  }
  const collapsedEnvs = [...byEnv];
  if (collapsedEnvs.length <= MAX_WS_TOPICS) {
    return { topics: collapsedEnvs, collapsed: true, dropped: 0 };
  }

  return {
    topics: collapsedEnvs.slice(0, MAX_WS_TOPICS),
    collapsed: true,
    dropped: collapsedEnvs.length - MAX_WS_TOPICS,
  };
}
