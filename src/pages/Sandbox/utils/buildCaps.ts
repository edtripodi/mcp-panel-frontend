import type { ScopeRef } from "../../../contexts/WorkspaceContext";

/** Capabilities del sistema build+push (contrato en `mcp::management_http::be_build`).
 *  - `build_push_be`: disparar `POST /services/{slug}/build`. Separada de
 *    `read_full`/mount de sandbox — un dev puede tener sandbox y NO poder
 *    buildear a producción. */
export const BUILD_CAP_SLUGS = {
  buildPushBe: "build_push_be",
} as const;

type HasCapFn = (capability: string, scope?: ScopeRef) => boolean;

function scopeOf(serviceSlug: string): ScopeRef {
  return { type: "service", id: serviceSlug };
}

export function canBuildPush(has: HasCapFn, serviceSlug: string): boolean {
  return has(BUILD_CAP_SLUGS.buildPushBe, scopeOf(serviceSlug));
}
