/** Estado de filtros de la tabla maestra de servicios en /sandbox.
 *  Un único useState objeto (CLAUDE.md rule 6). */
export interface SandboxFilters {
  /** Free-text sobre slug/name del service (server-side vía `search`). */
  serviceSearch: string;
  /** Stack del service (backend / frontend / etc). "" = sin filtro. Server-side. */
  stackFilter: string;
  /** Toggle client-side sobre el subset ya cargado: mostrar solo services
   *  que tengan lease activo (held_by_dev_id != null).
   *  // Filtro client-side autorizado: subset ya cargado, no acota la query. */
  onlyLeased: boolean;
}

export const EMPTY_SANDBOX_FILTERS: SandboxFilters = {
  serviceSearch: "",
  stackFilter: "",
  onlyLeased: false,
};
