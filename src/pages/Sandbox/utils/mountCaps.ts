import type { ScopeRef } from "../../../contexts/WorkspaceContext";

/** Capabilities del sistema mount (contrato en `mcp::management_http::mount`).
 *  - `mount_sandbox`: request/renew/release del lease.
 *  - `override_mount`: pasar `preempt=true` para robar el lease.
 *  - `manage_worktree`: crear/borrar worktrees. */
export const MOUNT_CAP_SLUGS = {
  mountSandbox: "mount_sandbox",
  overrideMount: "override_mount",
  manageWorktree: "manage_worktree",
} as const;

type HasCapFn = (capability: string, scope?: ScopeRef) => boolean;

function scopeOf(serviceSlug: string): ScopeRef {
  return { type: "service", id: serviceSlug };
}

export function canMount(has: HasCapFn, serviceSlug: string): boolean {
  return has(MOUNT_CAP_SLUGS.mountSandbox, scopeOf(serviceSlug));
}

export function canPreempt(has: HasCapFn, serviceSlug: string): boolean {
  return has(MOUNT_CAP_SLUGS.overrideMount, scopeOf(serviceSlug));
}

export function canManageWorktree(has: HasCapFn, serviceSlug: string): boolean {
  return has(MOUNT_CAP_SLUGS.manageWorktree, scopeOf(serviceSlug));
}
