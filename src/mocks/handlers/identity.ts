// Identidad del caller y bootstrap del workspace: /me, /me/workspace,
// /me/activity, /capabilities, /sso/users y el buscador global.

import type {
  MeActivityItem,
  MeResponse,
  SSOUser,
  SSOUsersPage,
  SearchHit,
  WorkspaceResponse,
} from "../../api/types";
import {
  CURRENT_DEV_ID,
  capabilities,
  capabilitySlugs,
  devById,
  devs,
  frontendProjects,
  memberships,
  services,
  teamsOfDev,
} from "../data/catalog";
import { allPlanEvents, allProgress, plans } from "../data/plans";
import { activeSprints } from "../data/work";
import { qNum, qStr, type MockRequest } from "../http";
import { route } from "../router";
import { byDateDesc, matches, paginate } from "./_shared";

route("GET /api/management/me", (): MeResponse => {
  const dev = devById(CURRENT_DEV_ID)!;
  return {
    dev: {
      id: dev.id,
      name: dev.name,
      email: dev.email,
      is_admin: dev.is_admin,
      is_enabled: dev.is_enabled,
      auth_provider: dev.auth_provider,
    },
    is_admin: dev.is_admin,
    can_manage: true,
    global_capabilities: dev.is_admin ? ["*"] : capabilitySlugs.slice(0, 4),
    memberships_count: teamsOfDev(CURRENT_DEV_ID).length,
  };
});

route("GET /api/management/me/workspace", (): WorkspaceResponse => {
  const dev = devById(CURRENT_DEV_ID)!;
  const mine = teamsOfDev(CURRENT_DEV_ID);

  // Mapa "scope_type:scope_id" → capabilities efectivas. El caller del mock es
  // admin, así que además del global se listan los scopes concretos para que
  // los chequeos scoped de la UI tengan de dónde leer.
  const effective: Record<string, string[]> = {
    "global:*": dev.is_admin ? capabilitySlugs : ["read_full", "read_basic"],
  };
  for (const s of services) {
    effective[`service:${s.slug}`] = capabilitySlugs;
  }
  for (const fp of frontendProjects) {
    effective[`frontend_project:${fp.slug}`] = capabilitySlugs;
  }

  return {
    me: { id: dev.id, is_admin: dev.is_admin },
    teams: mine.map((m) => ({
      team_role_slug: m.team_role.slug,
      scope_id: m.scope_id,
    })),
    effective_capabilities: effective,
    services: services.map((s) => ({
      slug: s.slug,
      consumers: frontendProjects
        .filter((fp) => fp.consumes.includes(s.slug))
        .map((fp) => fp.slug),
    })),
    active_sprints: activeSprints(),
    assignments: {
      plans_count: plans.filter(
        (p) =>
          p.assigned_dev_id === CURRENT_DEV_ID &&
          !["done", "fixed", "cancelled", "answered"].includes(p.status),
      ).length,
    },
    ttl_seconds: 300,
  };
});

route("GET /api/management/capabilities", () => capabilities);

// ---- Feed de actividad propia -------------------------------------------

route("GET /api/management/me/activity", (req: MockRequest) => {
  const kindFilter = qStr(req, "kind");

  const progressItems: MeActivityItem[] = allProgress()
    .filter((p) => p.author_dev_id === CURRENT_DEV_ID)
    .map((p) => ({
      kind: "progress",
      id: p.id,
      plan_id: p.plan.id,
      plan_title: p.plan.title,
      scope_type: p.plan.scope_type,
      scope_id: p.plan.scope_id,
      body_md: p.body_md,
      visibility: p.visibility,
      git_branch: p.git_branch,
      git_head_sha: p.git_head_sha,
      created_at: p.created_at,
    }));

  const eventItems: MeActivityItem[] = allPlanEvents()
    .filter((e) => e.actor_dev_id === CURRENT_DEV_ID)
    .map((e) => ({
      kind: "plan_event",
      id: e.id,
      plan_id: e.plan.id,
      plan_title: e.plan.title,
      scope_type: e.plan.scope_type,
      scope_id: e.plan.scope_id,
      event_kind: e.kind,
      payload_json: e.payload_json,
      created_at: e.created_at,
    }));

  let all = [...progressItems, ...eventItems];
  if (kindFilter === "progress" || kindFilter === "plan_event") {
    all = all.filter((i) => i.kind === kindFilter);
  }
  all.sort(byDateDesc((i) => i.created_at));

  const paged = paginate(all, req, { defaultSize: 20 });
  return {
    ...paged,
    count: paged.total,
    next_cursor: paged.has_more
      ? paged.items[paged.items.length - 1]?.created_at ?? null
      : null,
  };
});

// ---- Usuarios SSO --------------------------------------------------------

const ssoUsers: SSOUser[] = devs.map((d) => ({
  sso_subject: d.sso_subject ?? `sso-subject-${d.id}`,
  email: d.email,
  username: d.email.split("@")[0],
  name: d.name,
  is_active_in_auth: d.is_enabled,
  tipo_usuario: d.is_admin ? "admin" : "interno",
  local_dev: {
    id: d.id,
    is_enabled: d.is_enabled,
    auth_provider: d.auth_provider,
  },
}));

// Un par de usuarios que existen en el SSO pero todavía no tienen dev local:
// es el caso que el picker de alta necesita mostrar.
ssoUsers.push(
  {
    sso_subject: "sso-subject-90",
    email: "nuevo.ingreso@example.test",
    username: "nuevo.ingreso",
    name: "Nuevo Ingreso",
    is_active_in_auth: true,
    tipo_usuario: "interno",
    local_dev: null,
  },
  {
    sso_subject: "sso-subject-91",
    email: "consultora.externa@example.test",
    username: "consultora.externa",
    name: "Consultora Externa",
    is_active_in_auth: true,
    tipo_usuario: "externo",
    local_dev: null,
  },
);

route("GET /api/management/sso/users", (req: MockRequest): SSOUsersPage => {
  const q = qStr(req, "q") ?? qStr(req, "search") ?? "";
  const filtered = ssoUsers.filter(
    (u) => matches(u.email, q) || matches(u.name, q) || matches(u.username, q),
  );
  const pageSize = qNum(req, "page_size") ?? 20;
  const page = qNum(req, "page") ?? 1;
  const start = (page - 1) * pageSize;
  const slice = filtered.slice(start, start + pageSize);

  return {
    count: filtered.length,
    next: start + slice.length < filtered.length ? `?page=${page + 1}` : null,
    previous: page > 1 ? `?page=${page - 1}` : null,
    results: slice,
  };
});

// ---- Buscador global -----------------------------------------------------

route("GET /api/management/search", (req: MockRequest) => {
  const q = (qStr(req, "q") ?? "").trim();
  if (!q) return { results: [], count: 0 };

  const hits: SearchHit[] = [];

  for (const s of services) {
    if (matches(s.name, q) || matches(s.slug, q) || matches(s.domain, q)) {
      hits.push({
        kind: "service_doc",
        ref: s.slug,
        scope_type: "service",
        scope_id: s.slug,
        title: `${s.name} (${s.slug})`,
        snippet: `Backend ${s.stack} del dominio ${s.domain}.`,
        score: 0.92,
        target_url_hint: `get_service_doc(service="${s.slug}")`,
      });
    }
  }

  for (const fp of frontendProjects) {
    if (matches(fp.name, q) || matches(fp.slug, q)) {
      hits.push({
        kind: "frontend_project_doc",
        ref: fp.slug,
        scope_type: "frontend_project",
        scope_id: fp.slug,
        title: `${fp.name} (${fp.slug})`,
        snippet: `Frontend ${fp.stack}. Consume: ${fp.consumes.join(", ")}.`,
        score: 0.88,
        target_url_hint: `get_frontend_project_doc(slug="${fp.slug}")`,
      });
    }
  }

  for (const p of plans) {
    if (!matches(p.title, q)) continue;
    hits.push({
      kind: "plan",
      ref: String(p.id),
      scope_type: p.scope_type,
      scope_id: p.scope_id,
      title: `#${p.id} — ${p.title}`,
      snippet: p.body_preview ?? "",
      score: 0.75,
      target_url_hint: `get_plan(plan_id=${p.id})`,
    });
    if (hits.length > 40) break;
  }

  hits.sort((a, b) => b.score - a.score);
  return { results: hits, count: hits.length, items: hits };
});

// ---- Documentación embebida (`/brief`) ----------------------------------

route("GET /brief", () => ({
  title: "MCP Context Server — brief local",
  generated_at: new Date().toISOString(),
  body_md: `# Panel MCP — modo local

Este panel está corriendo **desconectado**: todas las respuestas vienen de un
dataset en memoria (\`src/mocks/\`), no hay ninguna llamada de red saliente.

## Qué es real y qué no

- La **navegación, los filtros, la paginación y las mutations** funcionan de
  verdad: el store en memoria se actualiza y los listados lo reflejan.
- Los **datos** son sintéticos y deterministas. Se regeneran igual en cada
  arranque; lo único que se mueve son las fechas, que son relativas a "ahora".
- El **estado se pierde al recargar**: el store vuelve al dataset semilla.

## Entidades del dataset

| Entidad | Cantidad |
|---|---|
| Devs | ${devs.length} |
| Services | ${services.length} |
| Frontend projects | ${frontendProjects.length} |
| Plans (todos los kinds) | ${plans.length} |
| Memberships | ${memberships.length} |
`,
}));
