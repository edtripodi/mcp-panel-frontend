/** Enum de tabs del ex-`ServiceDetailPanel`/`ServiceDetailTabs` (retirados
 *  en Fase C #2132). El type permanece porque `SandboxEmptyState` y
 *  `SbxBeBuildsHint` lo consumen como discriminante del callback
 *  `onSelectSlug(slug, tab?)` — el consumidor de esos callbacks decide qué
 *  hacer con el hint (p.ej. Sbx/BE lo ignora y siempre abre la sección
 *  Builds). Preservar hasta que ambos consumidores dejen de tipar el arg. */
export type ServiceDetailTab =
  | "summary"
  | "worktrees"
  | "commits"
  | "history"
  | "builds"
  | "queue"
  | "pipeline";
