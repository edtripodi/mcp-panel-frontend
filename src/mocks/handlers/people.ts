// Developers locales, teams (con sus memberships), grants y el catálogo de
// team_kinds. Es la mitad "administración de accesos" del panel.

import type {
  DevCapability,
  Grant,
  LocalDev,
  Membership,
  Team,
  TeamKind,
} from "../../api/types";
import {
  CURRENT_DEV_ID,
  capabilitySlugs,
  devById,
  devs,
  memberships,
  teamKinds,
  teams,
} from "../data/catalog";
import { llmUsage, llmUsageOf } from "../data/misc";
import { plans } from "../data/plans";
import { addAudit, grantSeq, grants } from "../data/work";
import {
  badRequest,
  bBool,
  bNum,
  bStr,
  conflict,
  notFound,
  qBool,
  qStr,
  requireStr,
  withStatus,
  type MockRequest,
} from "../http";
import { route } from "../router";
import { matches } from "./_shared";

// ---- Devs ----------------------------------------------------------------

route("GET /api/management/devs", (req: MockRequest): LocalDev[] => {
  const q = qStr(req, "q") ?? qStr(req, "search");
  const enabledOnly = qBool(req, "is_enabled");

  return devs.filter((d) => {
    if (enabledOnly !== undefined && d.is_enabled !== enabledOnly) return false;
    if (q && !(matches(d.name, q) || matches(d.email, q))) return false;
    return true;
  });
});

route("POST /api/management/devs", (req: MockRequest) => {
  const email = requireStr(req, "email");
  if (devs.some((d) => d.email === email)) {
    throw conflict("dev_exists", `Ya existe un dev local con el email ${email}.`);
  }
  const dev: LocalDev = {
    id: Math.max(...devs.map((d) => d.id)) + 1,
    name: bStr(req, "name") ?? email.split("@")[0],
    email,
    is_admin: false,
    is_enabled: bBool(req, "is_enabled") ?? true,
    auth_provider: "sso",
    sso_subject: bStr(req, "sso_subject") ?? null,
    host_account: null,
  };
  devs.push(dev);
  addAudit("create_dev", "dev", dev.id, { email });
  return withStatus(201, dev);
});

route("GET /api/management/devs/:id", (req: MockRequest) => {
  const dev = devById(Number(req.params.id));
  if (!dev) throw notFound(`No existe el dev #${req.params.id}.`);
  return dev;
});

route("PATCH /api/management/devs/:id", (req: MockRequest) => {
  const dev = devById(Number(req.params.id));
  if (!dev) throw notFound(`No existe el dev #${req.params.id}.`);

  const enabled = bBool(req, "is_enabled");
  if (enabled !== undefined) dev.is_enabled = enabled;
  const name = bStr(req, "name");
  if (name) dev.name = name;
  const isAdmin = bBool(req, "is_admin");
  if (isAdmin !== undefined) dev.is_admin = isAdmin;

  addAudit("update_dev", "dev", dev.id, { is_enabled: dev.is_enabled });
  return dev;
});

route("PUT /api/management/devs/:id/host_account", (req: MockRequest) => {
  const dev = devById(Number(req.params.id));
  if (!dev) throw notFound(`No existe el dev #${req.params.id}.`);

  const devName = requireStr(req, "dev_name");
  const pubkey = bStr(req, "ssh_pubkey");
  dev.host_account = {
    id: dev.host_account?.id ?? 400 + dev.id,
    dev_id: dev.id,
    host: bStr(req, "host") ?? "dev-host.local",
    dev_name: devName,
    has_key: Boolean(pubkey) || (dev.host_account?.has_key ?? false),
    desired_state: (bStr(req, "state") as "active" | "blocked") ?? "active",
    // El agente reconcilia async: arranca en `absent` y el panel lo ve
    // moverse en el próximo refetch.
    applied_state: pubkey ? "active" : "active_nokey",
  };
  addAudit("update_host_account", "host_account", dev.id, { dev_name: devName });
  return dev.host_account;
});

route("GET /api/management/devs/:id/capabilities", (req: MockRequest): DevCapability[] => {
  const devId = Number(req.params.id);
  const dev = devById(devId);
  if (!dev) throw notFound(`No existe el dev #${devId}.`);

  const out: DevCapability[] = [];

  if (dev.is_admin) {
    for (const cap of capabilitySlugs) {
      out.push({ capability: cap, scope_type: "global", scope_id: "*", source: "admin" });
    }
  }

  // Defaults heredados del team role.
  for (const m of memberships.filter((x) => x.dev.id === devId)) {
    const team = teams.find((t) => t.slug === m.team_role.slug);
    for (const cap of team?.default_capabilities ?? []) {
      out.push({
        capability: cap,
        scope_type: m.scope_type,
        scope_id: m.scope_id,
        source: "team_default",
      });
    }
  }

  // Grants explícitos.
  for (const g of grants.filter((x) => (x.dev_id ?? x.dev?.id) === devId)) {
    out.push({
      capability: g.capability,
      scope_type: g.scope_type,
      scope_id: g.scope_id,
      source: "grant",
      grant_id: g.id,
      expires_at: g.expires_at,
    });
  }

  return out;
});

route("GET /api/management/devs/:id/memberships", (req: MockRequest): Membership[] => {
  const devId = Number(req.params.id);
  if (!devById(devId)) throw notFound(`No existe el dev #${devId}.`);
  return memberships.filter((m) => m.dev.id === devId);
});

route("GET /api/management/devs/:id/usage", (req: MockRequest) => {
  const devId = Number(req.params.id);
  const row = llmUsageOf(devId);
  if (!row) throw notFound(`No hay consumo registrado para el dev #${devId}.`);
  return row;
});

route("PATCH /api/management/devs/:id/budget", (req: MockRequest) => {
  const devId = Number(req.params.id);
  const row = llmUsageOf(devId);
  if (!row) throw notFound(`No hay consumo registrado para el dev #${devId}.`);

  const maxBudget = bNum(req, "max_budget");
  if (maxBudget === undefined) throw badRequest("missing_field", "Falta `max_budget`.");
  row.max_budget = maxBudget;
  row.spend_pct = Number(((row.spend / maxBudget) * 100).toFixed(1));

  addAudit("update_budget", "dev", devId, { max_budget: maxBudget });
  return { dev_id: devId, max_budget: maxBudget };
});

route("POST /api/management/devs/:id/llm_key/rotate", (req: MockRequest) => {
  const devId = Number(req.params.id);
  const row = llmUsageOf(devId);
  if (!row) throw notFound(`No hay consumo registrado para el dev #${devId}.`);
  row.has_key = true;
  row.spend = 0;
  row.spend_pct = row.max_budget ? 0 : undefined;

  addAudit("rotate_llm_key", "dev", devId, null);
  return {
    dev_id: devId,
    key_alias: `sk-local-${devId}-${Math.random().toString(36).slice(2, 8)}`,
    rotated_at: new Date().toISOString(),
  };
});

// ---- Teams ---------------------------------------------------------------

route("GET /api/management/teams", (req: MockRequest): Team[] => {
  const kind = qStr(req, "kind");
  const q = qStr(req, "q");
  return teams
    .filter((t) => (!kind || t.kind === kind) && (!q || matches(t.name, q) || matches(t.slug, q)))
    .map(({ members: _members, ...rest }) => ({
      ...rest,
      member_count: memberships.filter((m) => m.team_role.slug === rest.slug).length,
    }));
});

route("POST /api/management/teams", (req: MockRequest) => {
  const slug = requireStr(req, "slug");
  if (teams.some((t) => t.slug === slug)) {
    throw conflict("team_exists", `Ya existe un team con el slug "${slug}".`);
  }
  const kind = requireStr(req, "kind");
  if (!teamKinds.some((k) => k.slug === kind)) {
    throw badRequest("invalid_kind", `"${kind}" no es un team kind válido.`);
  }

  const now = new Date().toISOString();
  const caps = Array.isArray(req.body.default_capabilities)
    ? (req.body.default_capabilities as string[])
    : teamKinds.find((k) => k.slug === kind)?.default_capabilities ?? [];

  const created = {
    slug,
    name: bStr(req, "name") ?? slug,
    kind,
    default_capabilities: caps,
    member_count: 0,
    created_at: now,
    updated_at: now,
    members: [],
  };
  teams.push(created);
  addAudit("create_team_role", "team_role", slug, { kind });

  const { members: _members, ...payload } = created;
  return withStatus(201, payload);
});

route("GET /api/management/teams/:slug", (req: MockRequest) => {
  const team = teams.find((t) => t.slug === req.params.slug);
  if (!team) throw notFound(`No existe el team "${req.params.slug}".`);
  const { members: _members, ...rest } = team;
  return {
    ...rest,
    member_count: memberships.filter((m) => m.team_role.slug === team.slug).length,
  };
});

route("PATCH /api/management/teams/:slug", (req: MockRequest) => {
  const team = teams.find((t) => t.slug === req.params.slug);
  if (!team) throw notFound(`No existe el team "${req.params.slug}".`);

  const name = bStr(req, "name");
  if (name) team.name = name;
  const kind = bStr(req, "kind");
  if (kind) team.kind = kind;
  if (Array.isArray(req.body.default_capabilities)) {
    team.default_capabilities = req.body.default_capabilities as string[];
  }
  team.updated_at = new Date().toISOString();
  addAudit("update_team_role", "team_role", team.slug, null);

  const { members: _members, ...rest } = team;
  return rest;
});

route("DELETE /api/management/teams/:slug", (req: MockRequest) => {
  const idx = teams.findIndex((t) => t.slug === req.params.slug);
  if (idx === -1) throw notFound(`No existe el team "${req.params.slug}".`);

  const slug = req.params.slug;
  const memberCount = memberships.filter((m) => m.team_role.slug === slug).length;
  const force = qBool(req, "force") ?? false;
  if (memberCount > 0 && !force) {
    throw conflict(
      "team_has_members",
      `El team todavía tiene ${memberCount} miembro(s). Usá force=true para borrarlo igual.`,
    );
  }

  teams.splice(idx, 1);
  for (let i = memberships.length - 1; i >= 0; i--) {
    if (memberships[i].team_role.slug === slug) memberships.splice(i, 1);
  }
  addAudit("delete_team_role", "team_role", slug, { forced: force });
  return { deleted: true, slug, removed_memberships: memberCount };
});

route("GET /api/management/teams/:slug/members", (req: MockRequest): Membership[] => {
  const team = teams.find((t) => t.slug === req.params.slug);
  if (!team) throw notFound(`No existe el team "${req.params.slug}".`);
  return memberships.filter((m) => m.team_role.slug === team.slug);
});

route("POST /api/management/teams/:slug/members", (req: MockRequest) => {
  const team = teams.find((t) => t.slug === req.params.slug);
  if (!team) throw notFound(`No existe el team "${req.params.slug}".`);

  const email = requireStr(req, "dev_email");
  const dev = devs.find((d) => d.email === email);
  if (!dev) throw badRequest("dev_not_found", `No hay un dev local con el email ${email}.`);

  const scopeType = bStr(req, "scope_type") ?? "global";
  const scopeId = bStr(req, "scope_id") ?? "*";
  const already = memberships.some(
    (m) => m.dev.id === dev.id && m.team_role.slug === team.slug && m.scope_id === scopeId,
  );
  if (already) throw conflict("already_member", "El dev ya es miembro en ese scope.");

  const membership: Membership = {
    id: Math.max(0, ...memberships.map((m) => m.id)) + 1,
    dev: { id: dev.id, email: dev.email, name: dev.name },
    team_role: { slug: team.slug, kind: team.kind, name: team.name },
    scope_type: scopeType,
    scope_id: scopeId,
    created_at: new Date().toISOString(),
  };
  memberships.push(membership);
  addAudit("add_member", "membership", membership.id, { dev_email: email, team_role_slug: team.slug });

  return withStatus(201, membership);
});

route("POST /api/management/teams/:slug/members/bulk", (req: MockRequest) => {
  const team = teams.find((t) => t.slug === req.params.slug);
  if (!team) throw notFound(`No existe el team "${req.params.slug}".`);

  const emails = Array.isArray(req.body.dev_emails)
    ? (req.body.dev_emails as string[])
    : [];
  const scopeType = bStr(req, "scope_type") ?? "global";
  const scopeId = bStr(req, "scope_id") ?? "*";

  let added = 0;
  let skipped = 0;
  const reasons: Record<string, string> = {};

  for (const email of emails) {
    const dev = devs.find((d) => d.email === email);
    if (!dev) {
      skipped += 1;
      reasons[email] = "dev_not_found";
      continue;
    }
    const already = memberships.some(
      (m) => m.dev.id === dev.id && m.team_role.slug === team.slug && m.scope_id === scopeId,
    );
    if (already) {
      skipped += 1;
      reasons[email] = "already_member";
      continue;
    }
    memberships.push({
      id: Math.max(0, ...memberships.map((m) => m.id)) + 1,
      dev: { id: dev.id, email: dev.email, name: dev.name },
      team_role: { slug: team.slug, kind: team.kind, name: team.name },
      scope_type: scopeType,
      scope_id: scopeId,
      created_at: new Date().toISOString(),
    });
    added += 1;
  }

  addAudit("bulk_add_members", "team_role", team.slug, { added, skipped });
  return {
    added,
    skipped,
    skipped_reasons: reasons,
    team_role_slug: team.slug,
    scope: `${scopeType}:${scopeId}`,
  };
});

route("DELETE /api/management/teams/:slug/members/:devId", (req: MockRequest) => {
  const slug = req.params.slug;
  const devId = Number(req.params.devId);
  const scopeType = qStr(req, "scope_type");
  const scopeId = qStr(req, "scope_id");

  const idx = memberships.findIndex(
    (m) =>
      m.team_role.slug === slug &&
      m.dev.id === devId &&
      (!scopeType || m.scope_type === scopeType) &&
      (!scopeId || m.scope_id === scopeId),
  );
  if (idx === -1) throw notFound("Esa membership no existe.");

  const [removed] = memberships.splice(idx, 1);
  addAudit("remove_member", "membership", removed.id, {
    dev_email: removed.dev.email,
    team_role_slug: slug,
  });
  return { removed: true, id: removed.id };
});

// ---- Grants --------------------------------------------------------------

route("GET /api/management/grants", (req: MockRequest): Grant[] => {
  const devId = qStr(req, "dev_id");
  const devEmail = qStr(req, "dev_email");
  const capability = qStr(req, "capability");
  const scopeType = qStr(req, "scope_type");
  const scopeId = qStr(req, "scope_id");
  const includeExpired = qBool(req, "include_expired") ?? true;

  return grants.filter((g) => {
    if (devId && String(g.dev_id ?? g.dev?.id) !== devId) return false;
    if (devEmail && g.dev?.email !== devEmail) return false;
    if (capability && g.capability !== capability) return false;
    if (scopeType && g.scope_type !== scopeType) return false;
    if (scopeId && g.scope_id !== scopeId) return false;
    if (!includeExpired && g.is_expired) return false;
    return true;
  });
});

route("POST /api/management/grants", (req: MockRequest) => {
  const capability = requireStr(req, "capability");
  const scopeType = requireStr(req, "scope_type");
  const scopeId = requireStr(req, "scope_id");
  const devEmail = bStr(req, "dev_email");
  const devIdBody = bNum(req, "dev_id");

  const dev = devEmail
    ? devs.find((d) => d.email === devEmail)
    : devIdBody !== undefined
      ? devById(devIdBody)
      : undefined;
  if (!dev) throw badRequest("dev_not_found", "No se pudo resolver el dev del grant.");

  const expires = bStr(req, "expires_at") ?? null;

  // El endpoint es idempotente: si ya existe el mismo (dev, cap, scope) se
  // actualiza el vencimiento en vez de duplicar.
  const existing = grants.find(
    (g) =>
      (g.dev_id ?? g.dev?.id) === dev.id &&
      g.capability === capability &&
      g.scope_type === scopeType &&
      g.scope_id === scopeId,
  );

  if (existing) {
    existing.expires_at = expires;
    existing.is_expired = expires !== null && Date.parse(expires) < Date.now();
    addAudit("grant_capability", "grant", existing.id, { capability, updated: true });
    return { ...existing, action: "updated" };
  }

  const created: Grant = {
    id: grantSeq(),
    dev: {
      id: dev.id,
      name: dev.name,
      email: dev.email,
      is_self: dev.id === CURRENT_DEV_ID,
    },
    dev_id: dev.id,
    capability,
    scope_type: scopeType,
    scope_id: scopeId,
    expires_at: expires,
    is_expired: false,
    created_at: new Date().toISOString(),
    granted_by_dev_id: CURRENT_DEV_ID,
    granted_by: {
      id: CURRENT_DEV_ID,
      name: devById(CURRENT_DEV_ID)!.name,
      email: devById(CURRENT_DEV_ID)!.email,
      is_self: true,
    },
  };
  grants.unshift(created);
  addAudit("grant_capability", "grant", created.id, { capability, dev_email: dev.email });

  return withStatus(201, { ...created, action: "created" });
});

route("DELETE /api/management/grants/:id", (req: MockRequest) => {
  const id = Number(req.params.id);
  const idx = grants.findIndex((g) => g.id === id);
  if (idx === -1) throw notFound(`No existe el grant #${id}.`);

  const [removed] = grants.splice(idx, 1);
  addAudit("revoke_grant", "grant", id, { capability: removed.capability });

  return {
    revoked: true,
    id,
    dev_email: removed.dev?.email ?? "",
    capability: removed.capability,
    scope: `${removed.scope_type}:${removed.scope_id}`,
  };
});

// ---- Team kinds ----------------------------------------------------------

route("GET /api/management/team_kinds", (): TeamKind[] => teamKinds);

route("POST /api/management/team_kinds", (req: MockRequest) => {
  const slug = requireStr(req, "slug");
  if (teamKinds.some((k) => k.slug === slug)) {
    throw conflict("kind_exists", `Ya existe un team kind con el slug "${slug}".`);
  }
  const now = new Date().toISOString();
  const created: TeamKind = {
    slug,
    name: bStr(req, "name") ?? slug,
    description_md: bStr(req, "description_md") ?? null,
    default_capabilities: Array.isArray(req.body.default_capabilities)
      ? (req.body.default_capabilities as string[])
      : [],
    is_builtin: false,
    created_at: now,
    updated_at: now,
  };
  teamKinds.push(created);
  addAudit("create_team_kind", "team_kind", slug, null);
  return withStatus(201, created);
});

route("PATCH /api/management/team_kinds/:slug", (req: MockRequest) => {
  const kind = teamKinds.find((k) => k.slug === req.params.slug);
  if (!kind) throw notFound(`No existe el team kind "${req.params.slug}".`);

  const name = bStr(req, "name");
  if (name) kind.name = name;
  const description = bStr(req, "description_md");
  if (description !== undefined) kind.description_md = description;
  if (Array.isArray(req.body.default_capabilities)) {
    kind.default_capabilities = req.body.default_capabilities as string[];
  }
  kind.updated_at = new Date().toISOString();
  addAudit("update_team_kind", "team_kind", kind.slug, null);
  return kind;
});

route("DELETE /api/management/team_kinds/:slug", (req: MockRequest) => {
  const idx = teamKinds.findIndex((k) => k.slug === req.params.slug);
  if (idx === -1) throw notFound(`No existe el team kind "${req.params.slug}".`);
  if (teamKinds[idx].is_builtin) {
    throw conflict("builtin_kind", "Los kinds built-in no se pueden borrar.");
  }
  const inUse = teams.filter((t) => t.kind === req.params.slug).length;
  if (inUse > 0) {
    throw conflict("kind_in_use", `${inUse} team(s) todavía usan este kind.`);
  }

  const [removed] = teamKinds.splice(idx, 1);
  addAudit("delete_team_kind", "team_kind", removed.slug, null);
  return { deleted: true, slug: removed.slug };
});

export { llmUsage, plans };
