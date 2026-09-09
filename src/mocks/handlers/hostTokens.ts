// Host tokens (plan #3428) — credenciales self-service de máquina, un token
// por dev por host. Cap + TTL configurables por env en el BE real; acá se
// fijan como constantes locales porque no hay env que leer.

import type { HostToken } from "../../api/types";
import { MockHttpError, notFound, withStatus, type MockRequest } from "../http";
import { route } from "../router";
import { makeSeq } from "../data/rng";

const MAX_PER_DEV = 5;
const DEFAULT_TTL_DAYS = 180;
const MAX_TTL_DAYS = 365;

const hostTokenSeq = makeSeq(40000);

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

// Seed: un par de tokens de ejemplo, uno vencido para que la UI de "expired"
// tenga algo que mostrar sin necesidad de esperar 180 días.
const hostTokens: HostToken[] = [
  {
    id: hostTokenSeq(),
    name: "laptop-personal",
    created_at: daysAgo(40),
    expires_at: daysFromNow(140),
    last_used_at: daysAgo(1),
    expired: false,
  },
  {
    id: hostTokenSeq(),
    name: "vm-ci-vieja",
    created_at: daysAgo(200),
    expires_at: daysAgo(20),
    last_used_at: daysAgo(25),
    expired: true,
  },
];

function liveTokens(): HostToken[] {
  return hostTokens.filter((t) => !t.expired);
}

route("GET /api/management/host_tokens", () => ({
  tokens: hostTokens,
  max_per_dev: MAX_PER_DEV,
  default_ttl_days: DEFAULT_TTL_DAYS,
  max_ttl_days: MAX_TTL_DAYS,
}));

route("POST /api/management/host_tokens", (req: MockRequest) => {
  const rawName = req.body.name;
  const name = typeof rawName === "string" ? rawName.trim() : "";
  if (!name) {
    throw new MockHttpError(400, {
      error: "name_required",
      hint: "Ponele un nombre que te ayude a reconocer esta máquina en la lista (ej. \"laptop-personal\").",
    });
  }

  const live = liveTokens();
  if (live.length >= MAX_PER_DEV) {
    const suggestion = live
      .slice()
      .sort((a, b) => {
        const aKey = a.last_used_at ?? a.created_at;
        const bKey = b.last_used_at ?? b.created_at;
        return aKey.localeCompare(bKey);
      })[0];
    throw new MockHttpError(409, {
      error: "too_many_tokens",
      live,
      suggestion: { id: suggestion.id, name: suggestion.name },
    });
  }

  const rawTtl = req.body.expires_in_days;
  const ttlDays = Math.min(
    typeof rawTtl === "number" && Number.isFinite(rawTtl) && rawTtl > 0
      ? rawTtl
      : DEFAULT_TTL_DAYS,
    MAX_TTL_DAYS,
  );

  const token: HostToken = {
    id: hostTokenSeq(),
    name,
    created_at: new Date().toISOString(),
    expires_at: daysFromNow(ttlDays),
    last_used_at: null,
    expired: false,
  };
  hostTokens.unshift(token);

  const plain = `hct_local_${Math.random().toString(36).slice(2, 10)}${Math.random()
    .toString(36)
    .slice(2, 10)}`;

  return withStatus(201, {
    token: plain,
    meta: { id: token.id, name: token.name, expires_at: token.expires_at },
  });
});

route("DELETE /api/management/host_tokens/:id", (req: MockRequest) => {
  const id = Number(req.params.id);
  const idx = hostTokens.findIndex((t) => t.id === id);
  if (idx === -1) throw notFound(`No existe el host token #${id}.`);
  hostTokens.splice(idx, 1);
  return { revoked: true, id };
});
