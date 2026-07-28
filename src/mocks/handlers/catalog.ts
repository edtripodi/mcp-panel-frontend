// Catálogo: services, frontend projects, consumers y los briefs markdown.

import type {
  FrontendProjectLite,
  ServiceConsumersResponse,
  ServiceLite,
} from "../../api/types";
import { frontendProjects, services } from "../data/catalog";
import { plans } from "../data/plans";
import { notFound, qStr, type MockRequest } from "../http";
import { route } from "../router";
import { matches } from "./_shared";

route("GET /api/management/services", (req: MockRequest): ServiceLite[] => {
  const q = qStr(req, "q");
  return services
    .filter((s) => !q || matches(s.name, q) || matches(s.slug, q) || matches(s.domain, q))
    .map(({ slug, name, stack, domain }) => ({ slug, name, stack, domain }));
});

route("GET /api/management/frontend_projects", (req: MockRequest): FrontendProjectLite[] => {
  const q = qStr(req, "q");
  const consumes = qStr(req, "consumes");
  return frontendProjects.filter((f) => {
    if (consumes && !f.consumes.includes(consumes)) return false;
    if (q && !(matches(f.name, q) || matches(f.slug, q))) return false;
    return true;
  });
});

route("GET /api/management/services/:slug/consumers", (req: MockRequest): ServiceConsumersResponse => {
  const slug = req.params.slug;
  const service = services.find((s) => s.slug === slug);
  if (!service) throw notFound(`No existe el service "${slug}".`);

  const consumers = frontendProjects
    .filter((f) => f.consumes.includes(slug))
    .map((f) => ({ slug: f.slug, name: f.name, stack: f.stack }));

  return {
    service_slug: service.slug,
    service_name: service.name,
    total: consumers.length,
    consumers,
  };
});

// ---- Briefs --------------------------------------------------------------
//
// El endpoint real devuelve markdown crudo (text/plain), no JSON: el consumer
// pide `responseType: "text"` con `transformResponse` identidad. Por eso estos
// handlers devuelven un string pelado.

function planStats(scopeType: string, scopeId: string): string {
  const subset = plans.filter((p) => p.scope_type === scopeType && p.scope_id === scopeId);
  const open = subset.filter((p) => !["done", "fixed", "cancelled", "answered"].includes(p.status));
  const bugs = subset.filter((p) => p.kind === "bug");
  return `- Ítems totales: **${subset.length}**\n- Abiertos: **${open.length}**\n- Bugs: **${bugs.length}**`;
}

route("GET /brief/:kind/:slug", (req: MockRequest): string => {
  const { kind, slug } = req.params;

  if (kind === "service" || kind === "services") {
    const service = services.find((s) => s.slug === slug);
    if (!service) throw notFound(`No hay brief para el service "${slug}".`);
    const consumers = frontendProjects.filter((f) => f.consumes.includes(slug));

    return `# ${service.name}

\`${service.slug}\` · stack **${service.stack}** · dominio **${service.domain}**

## Qué hace

Backend del dominio de ${service.domain}. Expone la API interna que consumen
los frontends del ecosistema y publica eventos para los workers asíncronos.

## Repo

\`${service.repo_path}\`

## Auto-fix

${service.auto_fix_enabled
  ? "Habilitado: el bot toma los bugs de este service y abre corridas automáticas."
  : "Deshabilitado: los bugs de este service se resuelven a mano."}

## Consumidores

${consumers.length === 0
  ? "_Ningún frontend declara consumirlo._"
  : consumers.map((c) => `- \`${c.slug}\` — ${c.name}`).join("\n")}

## Actividad

${planStats("service", slug)}

---

_Brief generado por el dataset local. No refleja ninguna infraestructura real._`;
  }

  if (kind === "frontend_project" || kind === "frontend_projects") {
    const fp = frontendProjects.find((f) => f.slug === slug);
    if (!fp) throw notFound(`No hay brief para el frontend project "${slug}".`);

    return `# ${fp.name}

\`${fp.slug}\` · stack **${fp.stack}**

## Qué es

Frontend del ecosistema. Se despliega como imagen estática y consume los
backends listados abajo a través del gateway interno.

## Repo

\`${fp.repo_path ?? "—"}\`

## Backends que consume

${fp.consumes.map((c) => {
  const svc = services.find((s) => s.slug === c);
  return `- \`${c}\`${svc ? ` — ${svc.name}` : ""}`;
}).join("\n")}

## Actividad

${planStats("frontend_project", slug)}

---

_Brief generado por el dataset local. No refleja ninguna infraestructura real._`;
  }

  throw notFound(`No hay briefs para el tipo "${kind}".`);
});
