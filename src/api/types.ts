// Shapes que devuelve el MCP. Mantener alineados con
// /api/management/* del backend.

/** Estado de la cuenta de host (dev_* en la zona dev .19) gobernada por el
 *  developer-server. Reconcilia async: applied_state lo reporta el agente. */
export interface HostAccount {
  id: number;
  dev_id: number;
  host: string;
  dev_name: string;
  has_key: boolean;
  desired_state: "active" | "blocked";
  applied_state: "absent" | "active" | "active_nokey" | "blocked" | "error";
}

export interface LocalDev {
  id: number;
  name: string;
  email: string;
  is_admin: boolean;
  is_enabled: boolean;
  auth_provider: string;
  sso_subject?: string | null;
  host_account?: HostAccount | null;
}

export interface SSOUser {
  sso_subject: string;
  email: string;
  username: string;
  name: string;
  is_active_in_auth: boolean;
  tipo_usuario: string;
  local_dev: { id: number; is_enabled: boolean; auth_provider: string } | null;
}

export interface SSOUsersPage {
  count: number;
  next: string | null;
  previous: string | null;
  results: SSOUser[];
}

export interface Team {
  slug: string;
  name: string;
  kind: string;
  default_capabilities: string[];
  member_count: number;
  created_at: string;
  updated_at: string;
}

export interface MembershipDev {
  id: number;
  email: string;
  name: string;
}

export interface TeamRoleSlim {
  slug: string;
  kind: string;
  name: string;
}

export interface Membership {
  id: number;
  dev: MembershipDev;
  team_role: TeamRoleSlim;
  scope_type: string;
  scope_id: string;
  created_at: string;
}

/** Enum de scope_types. Hardcoded — son los 4 fijos del modelo de Membership
 *  (service, frontend_project, cross, global). Para friendly names ver
 *  `SCOPE_TYPE_LABELS` en `labels.ts`. */
export const VALID_SCOPE_TYPES = [
  "service", "frontend_project", "cross", "global",
] as const;
export type ScopeType = (typeof VALID_SCOPE_TYPES)[number];

/** @deprecated Usar `useTeamKinds()` de `teamKinds.ts`. Acá sólo queda
 *  como puente mientras TeamsPage no se refactorea (Fase 5). Removido en
 *  Fase 5 del plan_teams_kinds_dinamicos. */
export const VALID_TEAM_KINDS = [
  "backend", "frontend", "qa", "devops", "tech_lead", "product", "other",
] as const;

/** Tipo de equipo (kind). Data-driven: viene de `GET /api/management/team_kinds`.
 *  Usar el hook `useTeamKinds()` (en `teamKinds.ts`) para obtener el listado
 *  vivo. Ya no hay enum hardcoded del lado FE. */
export interface TeamKind {
  slug: string;
  name: string;
  description_md: string | null;
  default_capabilities: string[];
  is_builtin: boolean;
  created_at: string | null;
  updated_at: string | null;
}

/** Lite shape del catálogo de servicios (`GET /api/management/services`). */
export interface ServiceLite {
  slug: string;
  name: string;
  stack: string | null;
  domain: string | null;
}

/** Lite shape del catálogo de frontend projects
 *  (`GET /api/management/frontend_projects`). */
export interface FrontendProjectLite {
  slug: string;
  name: string;
  stack: string | null;
  consumes: string[];
}
