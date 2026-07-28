// Catálogo base del dataset mock: devs, teams, kinds, capabilities, services
// y frontend projects. Todo lo demás (plans, jobs, mounts, métricas) se cuelga
// de estos ids, así que este archivo es el que hay que tocar primero si se
// quiere agrandar el universo de prueba.
//
// Nombres y slugs son genéricos a propósito — el panel corre desconectado, no
// tiene por qué espejar la infraestructura real de nadie.

import type {
  CapabilityInfo,
} from "../../api/capabilities";
import type {
  FrontendProjectLite,
  HostAccount,
  LocalDev,
  Membership,
  ServiceLite,
  Team,
  TeamKind,
} from "../../api/types";
import { DAY, isoAgo, pick, rng } from "./rng";

/** Dev que representa al caller autenticado. Coincide con `MOCK_SESSION_USER`
 *  de `src/auth/session.ts`. */
export const CURRENT_DEV_ID = 1;

/** Id del bot auto-fixer. Tiene que coincidir con `AUTO_FIXER_DEV_ID` de
 *  `src/api/constants.ts` para que la UI lo pinte como bot. */
export const BOT_DEV_ID = 29;

interface DevSeed {
  id: number;
  name: string;
  email: string;
  is_admin: boolean;
  is_enabled: boolean;
}

const DEV_SEEDS: DevSeed[] = [
  { id: CURRENT_DEV_ID, name: "Dev Local", email: "dev.local@example.test", is_admin: true, is_enabled: true },
  { id: 2, name: "Ana Ríos", email: "ana.rios@example.test", is_admin: false, is_enabled: true },
  { id: 3, name: "Bruno Paz", email: "bruno.paz@example.test", is_admin: false, is_enabled: true },
  { id: 4, name: "Carla Méndez", email: "carla.mendez@example.test", is_admin: true, is_enabled: true },
  { id: 5, name: "Diego Salas", email: "diego.salas@example.test", is_admin: false, is_enabled: true },
  { id: 6, name: "Elena Ferrer", email: "elena.ferrer@example.test", is_admin: false, is_enabled: true },
  { id: 7, name: "Facundo Oliva", email: "facundo.oliva@example.test", is_admin: false, is_enabled: false },
  { id: 8, name: "Gabriela Ruiz", email: "gabriela.ruiz@example.test", is_admin: false, is_enabled: true },
  { id: BOT_DEV_ID, name: "Auto-fixer", email: "autofixer@example.test", is_admin: false, is_enabled: true },
];

function hostAccountFor(dev: DevSeed): HostAccount | null {
  if (dev.id === BOT_DEV_ID || !dev.is_enabled) return null;
  return {
    id: 400 + dev.id,
    dev_id: dev.id,
    host: "dev-host.local",
    dev_name: dev.email.split("@")[0].replace(".", "_"),
    has_key: dev.id % 3 !== 0,
    desired_state: "active",
    applied_state: dev.id % 4 === 0 ? "active_nokey" : "active",
  };
}

export const devs: LocalDev[] = DEV_SEEDS.map((d) => ({
  id: d.id,
  name: d.name,
  email: d.email,
  is_admin: d.is_admin,
  is_enabled: d.is_enabled,
  auth_provider: d.id === BOT_DEV_ID ? "local" : "sso",
  sso_subject: d.id === BOT_DEV_ID ? null : `sso-subject-${d.id}`,
  host_account: hostAccountFor(d),
}));

export function devById(id: number): LocalDev | undefined {
  return devs.find((d) => d.id === id);
}

/** Ids de humanos (excluye al bot) — lo que se usa para repartir autoría. */
export const humanDevIds = devs
  .filter((d) => d.id !== BOT_DEV_ID)
  .map((d) => d.id);

// ---- Capabilities --------------------------------------------------------

export const capabilities: CapabilityInfo[] = [
  { slug: "read_full", description: "Lectura completa del scope (planes, bugs, catálogo, sandbox)." },
  { slug: "read_basic", description: "Lectura acotada: sólo listados y metadata pública." },
  { slug: "manage_devs", description: "Alta, baja y habilitación de developers locales." },
  { slug: "manage_teams", description: "Crear y editar team roles y sus miembros." },
  { slug: "manage_grants", description: "Otorgar y revocar capabilities sobre un scope." },
  { slug: "manage_ideas", description: "Triage de la pileta de ideas: promover, descartar, marcar duplicado." },
  { slug: "create_idea", description: "Cargar ideas nuevas en la pileta de descubrimiento." },
  { slug: "claim_task", description: "Tomar tareas asignadas a un team role." },
  { slug: "answer_design", description: "Responder preguntas del designer en el pipeline de features." },
  { slug: "approve_design", description: "Aprobar un diseño y habilitar el merge del executor." },
  { slug: "promote_prod", description: "Promover imágenes al host de producción." },
  { slug: "manage_sprints", description: "Crear, editar y cerrar sprints." },
  { slug: "write_plans", description: "Crear y editar planes, bugs y feature requests." },
];

export const capabilitySlugs = capabilities.map((c) => c.slug);

// ---- Team kinds ----------------------------------------------------------

export const teamKinds: TeamKind[] = [
  {
    slug: "backend",
    name: "Backend",
    description_md: "Equipos que staffean servicios de backend.",
    default_capabilities: ["read_full", "write_plans", "claim_task"],
    is_builtin: true,
    created_at: isoAgo(240 * DAY),
    updated_at: isoAgo(120 * DAY),
  },
  {
    slug: "frontend",
    name: "Frontend",
    description_md: "Equipos que staffean proyectos de frontend.",
    default_capabilities: ["read_full", "write_plans", "claim_task"],
    is_builtin: true,
    created_at: isoAgo(240 * DAY),
    updated_at: isoAgo(120 * DAY),
  },
  {
    slug: "qa",
    name: "QA",
    description_md: "Verificación y reporte de bugs.",
    default_capabilities: ["read_full", "write_plans"],
    is_builtin: true,
    created_at: isoAgo(240 * DAY),
    updated_at: null,
  },
  {
    slug: "devops",
    name: "DevOps",
    description_md: "Infraestructura, deploys y sandboxes.",
    default_capabilities: ["read_full", "promote_prod"],
    is_builtin: true,
    created_at: isoAgo(240 * DAY),
    updated_at: null,
  },
  {
    slug: "tech_lead",
    name: "Tech lead",
    description_md: "Referentes técnicos: aprueban diseños y merges.",
    default_capabilities: ["read_full", "approve_design", "answer_design", "manage_sprints"],
    is_builtin: true,
    created_at: isoAgo(240 * DAY),
    updated_at: null,
  },
  {
    slug: "product",
    name: "Producto",
    description_md: "Triage de ideas y priorización comercial.",
    default_capabilities: ["read_basic", "manage_ideas", "create_idea"],
    is_builtin: false,
    created_at: isoAgo(90 * DAY),
    updated_at: isoAgo(14 * DAY),
  },
];

// ---- Services y frontend projects ---------------------------------------

interface ServiceSeed extends ServiceLite {
  repo_path: string;
  auto_fix_enabled: boolean;
}

export const services: ServiceSeed[] = [
  { slug: "billing_api", name: "Billing API", stack: "django", domain: "facturación", repo_path: "git@local:mock/billing_api.git", auto_fix_enabled: true },
  { slug: "catalog_api", name: "Catalog API", stack: "django", domain: "catálogo", repo_path: "git@local:mock/catalog_api.git", auto_fix_enabled: true },
  { slug: "identity_api", name: "Identity API", stack: "django", domain: "identidad", repo_path: "git@local:mock/identity_api.git", auto_fix_enabled: false },
  { slug: "logistics_api", name: "Logistics API", stack: "fastapi", domain: "logística", repo_path: "git@local:mock/logistics_api.git", auto_fix_enabled: true },
  { slug: "notifier", name: "Notifier", stack: "fastapi", domain: "mensajería", repo_path: "git@local:mock/notifier.git", auto_fix_enabled: false },
  { slug: "reporting_api", name: "Reporting API", stack: "django", domain: "reportes", repo_path: "git@local:mock/reporting_api.git", auto_fix_enabled: true },
];

export const serviceSlugs = services.map((s) => s.slug);

export const frontendProjects: FrontendProjectLite[] = [
  {
    slug: "web_admin",
    name: "Web Admin",
    stack: "react",
    consumes: ["billing_api", "catalog_api", "identity_api"],
    repo_path: "git@local:mock/web_admin.git",
  },
  {
    slug: "web_shop",
    name: "Web Shop",
    stack: "react",
    consumes: ["catalog_api", "billing_api"],
    repo_path: "git@local:mock/web_shop.git",
  },
  {
    slug: "ops_console",
    name: "Ops Console",
    stack: "react",
    consumes: ["logistics_api", "reporting_api", "notifier"],
    repo_path: "git@local:mock/ops_console.git",
  },
  {
    slug: "partner_portal",
    name: "Partner Portal",
    stack: "vue",
    consumes: ["catalog_api", "identity_api"],
    repo_path: "git@local:mock/partner_portal.git",
  },
];

export const fpSlugs = frontendProjects.map((f) => f.slug);

/** Todos los scopes válidos del dataset, para repartir plans/grants/sprints. */
export const scopes: Array<{ scope_type: "service" | "frontend_project"; scope_id: string }> = [
  ...serviceSlugs.map((s) => ({ scope_type: "service" as const, scope_id: s })),
  ...fpSlugs.map((s) => ({ scope_type: "frontend_project" as const, scope_id: s })),
];

// ---- Teams y memberships -------------------------------------------------

interface TeamSeed extends Team {
  members: Array<{ dev_id: number; scope_type: string; scope_id: string }>;
}

function team(
  slug: string,
  name: string,
  kind: string,
  caps: string[],
  members: Array<[number, string, string]>,
): TeamSeed {
  return {
    slug,
    name,
    kind,
    default_capabilities: caps,
    member_count: members.length,
    created_at: isoAgo(200 * DAY),
    updated_at: isoAgo(10 * DAY),
    members: members.map(([dev_id, scope_type, scope_id]) => ({
      dev_id,
      scope_type,
      scope_id,
    })),
  };
}

export const teams: TeamSeed[] = [
  team("core_backend", "Core Backend", "backend", ["read_full", "write_plans", "claim_task"], [
    [1, "service", "billing_api"],
    [2, "service", "billing_api"],
    [3, "service", "catalog_api"],
    [5, "service", "logistics_api"],
  ]),
  team("web_frontend", "Web Frontend", "frontend", ["read_full", "write_plans", "claim_task"], [
    [1, "frontend_project", "web_admin"],
    [4, "frontend_project", "web_admin"],
    [6, "frontend_project", "web_shop"],
    [8, "frontend_project", "ops_console"],
  ]),
  team("quality", "Quality", "qa", ["read_full", "write_plans"], [
    [6, "cross", "*"],
    [8, "cross", "*"],
  ]),
  team("platform", "Platform", "devops", ["read_full", "promote_prod"], [
    [1, "global", "*"],
    [5, "global", "*"],
  ]),
  team("leads", "Tech leads", "tech_lead", ["read_full", "approve_design", "answer_design", "manage_sprints"], [
    [1, "global", "*"],
    [4, "global", "*"],
  ]),
  team("discovery", "Discovery", "product", ["read_basic", "manage_ideas", "create_idea"], [
    [4, "cross", "*"],
    [2, "cross", "*"],
  ]),
];

export const teamSlugs = teams.map((t) => t.slug);

let membershipSeq = 1000;

export const memberships: Membership[] = teams.flatMap((t) =>
  t.members.map((m) => {
    const dev = devById(m.dev_id)!;
    membershipSeq += 1;
    return {
      id: membershipSeq,
      dev: { id: dev.id, email: dev.email, name: dev.name },
      team_role: { slug: t.slug, kind: t.kind, name: t.name },
      scope_type: m.scope_type,
      scope_id: m.scope_id,
      created_at: isoAgo(rng() * 180 * DAY),
    } satisfies Membership;
  }),
);

/** Team roles de los que un dev es miembro. */
export function teamsOfDev(devId: number): Membership[] {
  return memberships.filter((m) => m.dev.id === devId);
}

/** Slug de team aleatorio pero estable para asignaciones por rol. */
export function randomTeamSlug(): string {
  return pick(teamSlugs);
}
