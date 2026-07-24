import type {
  LogEnv, LogSourceTree, LogSourceTreeComponent,
} from "../../../api/types";
import type { SourceSelection } from "../types/filters";
import { parseLogKey } from "./serializeFilters";

// Álgebra de la selección del árbol de fuentes. Vive aparte de
// `topicsForSelection` (que traduce la selección al `subscribe` del WS)
// porque el árbol la necesita desde la Fase 2, antes de que exista el live
// tail, y porque son dos responsabilidades distintas: acá se decide QUÉ está
// seleccionado, allá CÓMO se pide.
//
// Un item de la selección es siempre un key del catálogo o un comodín
// derivado de él, en tres granularidades:
//   logs.<env>.*.*              entorno entero
//   logs.<env>.<slug>.*         slug entero (= `log_key_pattern` de /sources)
//   logs.<env>.<slug>.<comp>    un componente (= `log_key` de /sources)

export interface SourceSlugNode {
  slug: string;
  kind: string;
  /** `log_key_pattern` tal cual viene de `/sources`. */
  pattern: string;
  components: LogSourceTreeComponent[];
}

export interface SourceKindNode {
  kind: string;
  slugs: SourceSlugNode[];
}

export interface SourceEnvNode {
  env: LogEnv;
  kinds: SourceKindNode[];
  /** Todos los slugs del entorno, sin el corte por kind — la selección no
   *  distingue be/fe. */
  slugs: SourceSlugNode[];
}

export function envWildcard(env: LogEnv): string {
  return `logs.${env}.*.*`;
}

/** `logs.sandbox.gotita.celery_worker` → `gotita/celery_worker`. El comodín
 *  de componente se muestra como el proyecto entero y el de slug, como el
 *  entorno entero. Lo usan el encabezado del terminal y su rail. */
export function describeLogKey(key: string): string | null {
  const parts = key.split(".");
  if (parts.length !== 4 || parts[0] !== "logs") return null;
  const [, env, slug, component] = parts;
  if (slug === "*") return `todo ${env}`;
  return component === "*" ? slug : `${slug}/${component}`;
}

/** Resumen de una selección para un rótulo de una línea. */
export function describeSelection(selection: SourceSelection): string {
  const labels = selection
    .map(describeLogKey)
    .filter((l): l is string => l !== null);
  if (labels.length === 0) return "todo el entorno";
  if (labels.length <= 2) return labels.join(" · ");
  return `${labels[0]} +${labels.length - 1}`;
}

/** Arma el índice de render + selección del `tree` de `/logs/sources`.
 *  `envs` fija el orden y qué entornos se muestran (el filtro `env` de la
 *  página); un entorno sin fuentes igual aparece, con su nodo vacío, para
 *  que la UI pueda decir por qué está vacío en vez de esconderlo. */
export function buildSourceIndex(
  tree: LogSourceTree | undefined,
  envs: readonly LogEnv[],
): SourceEnvNode[] {
  return envs.map((env) => {
    const byKind = tree?.[env] ?? {};
    const kinds: SourceKindNode[] = Object.keys(byKind)
      .sort(compareKind)
      .map((kind) => ({
        kind,
        slugs: Object.entries(byKind[kind] ?? {})
          .map(([slug, node]) => ({
            slug,
            kind,
            pattern: node?.log_key_pattern ?? `logs.${env}.${slug}.*`,
            components: (node?.components ?? []).filter(Boolean),
          }))
          .sort((a, b) => a.slug.localeCompare(b.slug)),
      }))
      .filter((k) => k.slugs.length > 0);
    return { env, kinds, slugs: kinds.flatMap((k) => k.slugs) };
  });
}

/** `be` y `fe` primero (son el 100% de los casos sanos); `unknown` al final
 *  — es la señal de que Vector mira un container fuera del catálogo. */
function compareKind(a: string, b: string): number {
  const order = (k: string) => (k === "be" ? 0 : k === "fe" ? 1 : 2);
  return order(a) - order(b) || a.localeCompare(b);
}

export type NodeState = "none" | "some" | "all";

function keysOfEnv(selection: SourceSelection, env: LogEnv): Set<string> {
  const out = new Set<string>();
  for (const key of selection) {
    if (parseLogKey(key)?.env === env) out.add(key);
  }
  return out;
}

export function isComponentSelected(
  selection: SourceSelection,
  env: LogEnv,
  slugPattern: string,
  logKey: string,
): boolean {
  return (
    selection.includes(logKey) ||
    selection.includes(slugPattern) ||
    selection.includes(envWildcard(env))
  );
}

export function slugState(
  selection: SourceSelection,
  envNode: SourceEnvNode,
  slug: SourceSlugNode,
): NodeState {
  if (
    selection.includes(envWildcard(envNode.env)) ||
    selection.includes(slug.pattern)
  ) {
    return "all";
  }
  const total = slug.components.length;
  if (total === 0) return "none";
  const picked = slug.components.filter((c) =>
    selection.includes(c.log_key),
  ).length;
  if (picked === 0) return "none";
  return picked === total ? "all" : "some";
}

export function envState(
  selection: SourceSelection,
  envNode: SourceEnvNode,
): NodeState {
  if (selection.includes(envWildcard(envNode.env))) return "all";
  if (envNode.slugs.length === 0) return "none";
  const states = envNode.slugs.map((s) => slugState(selection, envNode, s));
  if (states.every((s) => s === "all")) return "all";
  if (states.every((s) => s === "none")) return "none";
  return "some";
}

export function kindState(
  selection: SourceSelection,
  envNode: SourceEnvNode,
  kind: SourceKindNode,
): NodeState {
  if (selection.includes(envWildcard(envNode.env))) return "all";
  if (kind.slugs.length === 0) return "none";
  const states = kind.slugs.map((s) => slugState(selection, envNode, s));
  if (states.every((s) => s === "all")) return "all";
  if (states.every((s) => s === "none")) return "none";
  return "some";
}

/** Baja el comodín de entorno a los patrones de cada slug, para poder
 *  destildar uno solo sin perder el resto. */
function expandEnv(
  selection: SourceSelection,
  envNode: SourceEnvNode,
): string[] {
  const wildcard = envWildcard(envNode.env);
  if (!selection.includes(wildcard)) return [...selection];
  return [
    ...selection.filter((k) => k !== wildcard),
    ...envNode.slugs.map((s) => s.pattern),
  ];
}

/** Baja el patrón de un slug a los `log_key` de sus componentes. */
function expandSlug(selection: string[], slug: SourceSlugNode): string[] {
  if (!selection.includes(slug.pattern)) return selection;
  return [
    ...selection.filter((k) => k !== slug.pattern),
    ...slug.components.map((c) => c.log_key),
  ];
}

/** Vuelve a subir lo que quedó completo: componentes → patrón del slug,
 *  slugs → comodín del entorno. Mantiene la URL corta y, sobre todo, baja la
 *  cantidad de topics del `subscribe` (techo de 50 por conexión). */
function collapse(selection: string[], envNode: SourceEnvNode): string[] {
  let out = [...new Set(selection)];
  for (const slug of envNode.slugs) {
    if (slug.components.length === 0) continue;
    const all = slug.components.every((c) => out.includes(c.log_key));
    if (!all) continue;
    out = out.filter(
      (k) => !slug.components.some((c) => c.log_key === k),
    );
    out.push(slug.pattern);
  }
  const everySlug =
    envNode.slugs.length > 0 &&
    envNode.slugs.every((s) => out.includes(s.pattern));
  if (everySlug) {
    out = out.filter((k) => !envNode.slugs.some((s) => s.pattern === k));
    out.push(envWildcard(envNode.env));
  }
  return out;
}

export function toggleEnv(
  selection: SourceSelection,
  envNode: SourceEnvNode,
): string[] {
  const others = selection.filter(
    (k) => !keysOfEnv(selection, envNode.env).has(k),
  );
  if (envState(selection, envNode) === "all") return others;
  return [...others, envWildcard(envNode.env)];
}

export function toggleSlug(
  selection: SourceSelection,
  envNode: SourceEnvNode,
  slug: SourceSlugNode,
): string[] {
  const expanded = expandEnv(selection, envNode);
  const withoutSlug = expanded.filter(
    (k) => k !== slug.pattern && !slug.components.some((c) => c.log_key === k),
  );
  if (slugState(selection, envNode, slug) === "all") {
    return collapse(withoutSlug, envNode);
  }
  return collapse([...withoutSlug, slug.pattern], envNode);
}

/** "Seleccionar todos" de un kind (Backends / Frontends / Sin catalogar).
 *
 *  Marca los **patrones** de cada slug y no sus componentes uno por uno: un
 *  `logs.<env>.<slug>.*` cubre a todos los hijos con **un** topic, y el techo
 *  del bus son 50 por conexión. `collapse` se encarga de subirlo al comodín
 *  del entorno si con esto quedaron todos. */
export function toggleKind(
  selection: SourceSelection,
  envNode: SourceEnvNode,
  kind: SourceKindNode,
): string[] {
  const expanded = expandEnv(selection, envNode);
  const withoutKind = expanded.filter(
    (k) =>
      !kind.slugs.some(
        (s) => s.pattern === k || s.components.some((c) => c.log_key === k),
      ),
  );
  if (kindState(selection, envNode, kind) === "all") {
    return collapse(withoutKind, envNode);
  }
  return collapse([...withoutKind, ...kind.slugs.map((s) => s.pattern)], envNode);
}

export function toggleComponent(
  selection: SourceSelection,
  envNode: SourceEnvNode,
  slug: SourceSlugNode,
  logKey: string,
): string[] {
  const expanded = expandSlug(expandEnv(selection, envNode), slug);
  const next = expanded.includes(logKey)
    ? expanded.filter((k) => k !== logKey)
    : [...expanded, logKey];
  return collapse(next, envNode);
}

/** Etiqueta humana de una fuente `stale`: cuánto hace que no reporta. Nunca
 *  devuelve `-` ni `Sin datos`. */
export function staleLabel(lastSeenAt: string | null | undefined): string {
  if (!lastSeenAt) return "Sin reportes registrados";
  const ms = Date.now() - new Date(lastSeenAt).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "Sin reportes recientes";
  const min = Math.floor(ms / 60_000);
  if (min < 60) return `Sin reportar hace ${min} min`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `Sin reportar hace ${hours} h`;
  const days = Math.floor(hours / 24);
  return `Sin reportar hace ${days} día${days === 1 ? "" : "s"}`;
}
