// Router de paths del API mock.
//
// Las rutas se declaran con la misma forma que el backend real
// (`"GET /api/management/plans/:id/events"`) y se compilan a regex una sola
// vez al registrarlas. El matching respeta el orden de registro, así que las
// rutas literales tienen que ir ANTES que las paramétricas cuando compiten
// por el mismo shape: `/plans/summary_by_kind` antes que `/plans/:id`.

import type { HttpMethod, MockHandler, MockRequest } from "./http";

interface CompiledRoute {
  method: HttpMethod;
  /** Patrón original, para mensajes de diagnóstico. */
  pattern: string;
  regex: RegExp;
  paramNames: string[];
  handler: MockHandler;
}

const routes: CompiledRoute[] = [];

function compile(pattern: string): { regex: RegExp; paramNames: string[] } {
  const paramNames: string[] = [];
  const source = pattern
    .split("/")
    .map((segment) => {
      if (!segment) return "";
      if (segment.startsWith(":")) {
        paramNames.push(segment.slice(1));
        // Los ids del MCP son numéricos o slugs; el SHA de un commit puede
        // traer hex largo. Cualquier cosa menos `/`.
        return "/([^/]+)";
      }
      return `/${segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`;
    })
    .join("");
  return { regex: new RegExp(`^${source}/?$`), paramNames };
}

/** Registra una ruta. `spec` es `"<METHOD> <path>"`. */
export function route(spec: string, handler: MockHandler): void {
  const sepIdx = spec.indexOf(" ");
  const method = spec.slice(0, sepIdx).toLowerCase() as HttpMethod;
  const pattern = spec.slice(sepIdx + 1);
  const { regex, paramNames } = compile(pattern);
  routes.push({ method, pattern, regex, paramNames, handler });
}

/** Registra un grupo de rutas de una sola vez, preservando el orden. */
export function routes_(table: Record<string, MockHandler>): void {
  for (const [spec, handler] of Object.entries(table)) route(spec, handler);
}

export interface RouteMatch {
  handler: MockHandler;
  params: Record<string, string>;
}

export function matchRoute(
  method: HttpMethod,
  path: string,
): RouteMatch | null {
  for (const r of routes) {
    if (r.method !== method) continue;
    const m = r.regex.exec(path);
    if (!m) continue;
    const params: Record<string, string> = {};
    r.paramNames.forEach((name, i) => {
      params[name] = decodeURIComponent(m[i + 1] ?? "");
    });
    return { handler: r.handler, params };
  }
  return null;
}

/** Sólo para diagnóstico: cuántas rutas hay registradas. */
export function routeCount(): number {
  return routes.length;
}

/** Listado de patrones registrados, para el log de arranque en dev. */
export function listRoutes(): string[] {
  return routes.map((r) => `${r.method.toUpperCase()} ${r.pattern}`);
}

export type { MockRequest };
