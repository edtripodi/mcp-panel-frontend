import { IDEA_STATUS_VALUES, type IdeaStatus } from "../../../api/types";

export interface IdeaFilters {
  /** Salto directo por ID exacto. "" = sin filtro (paridad con /plans, /notes). */
  id: string;
  /** Búsqueda libre sobre `title`. Se manda al server como `?q=`; si el server
   *  todavía no lo soporta, se aplica client-side sobre la página actual. */
  q: string;
  /** Single-value server-side. "" = todos los estados. */
  status: IdeaStatus | "";
  /** Slug de FrontendProject. "" = sin filtro. */
  fe_project_slug: string;
  /** Slug de team_role dueño. "" = sin filtro. */
  owner_team_role_slug: string;
}

export const EMPTY_FILTERS: IdeaFilters = {
  id: "",
  q: "",
  status: "",
  fe_project_slug: "",
  owner_team_role_slug: "",
};

/** True si al menos un filtro está aplicado. Se usa para mostrar/ocultar el
 *  botón "Limpiar" en `IdeasFilters`. */
export function hasActiveFilters(f: IdeaFilters): boolean {
  return (
    f.id !== ""
    || f.q !== ""
    || f.status !== ""
    || f.fe_project_slug !== ""
    || f.owner_team_role_slug !== ""
  );
}

export { IDEA_STATUS_VALUES };
