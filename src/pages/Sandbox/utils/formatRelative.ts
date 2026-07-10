/** "hace 5m" / "hace 3h" / "hace 2d" a partir de un ISO-8601. Sirve para
 *  timestamps humanos donde el valor absoluto (fecha completa) queda en el
 *  tooltip. Contraparte de `formatDateTime` (absoluto).
 *
 *  Este util existe en varios componentes del sandbox (`WorktreesTable`,
 *  `MountRecentCommitsList`, `MountRecentActivityBlock`, `MountStatusCard`)
 *  como copias privadas — el `SandboxAuditTable` es la primera consumida
 *  intencionada del helper compartido. Los otros pueden migrar en un futuro
 *  cleanup, pero no ahora (fuera de scope). */
export function formatRelative(iso: string | null | undefined): string {
  if (iso == null) return "nunca";
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return "—";
  const diffSec = Math.floor((Date.now() - then) / 1000);
  if (diffSec < 0) return "en el futuro";
  if (diffSec < 60) return `hace ${diffSec}s`;
  if (diffSec < 3600) return `hace ${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86400) return `hace ${Math.floor(diffSec / 3600)}h`;
  return `hace ${Math.floor(diffSec / 86400)}d`;
}
