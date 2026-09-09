import assert from "node:assert/strict";
import test from "node:test";
import type {
  BeProdStatusItem,
  BeProdStatusRemote,
  BeProdLastDeploy,
  BeProdPromotions,
  LastMigrationInfo,
} from "../../../../../api/types";
import { computeTint } from "../utils/prodStatusTint";

// Recreación local del ex-`operativa.test.ts` — la prioridad de tint
// (danger > warning > success > null) alimenta hoy tanto el chip por
// minicard como el bloque resumen del `BackendOpsModal`.

function mkItem(overrides: {
  slug?: string;
  remote?: BeProdStatusRemote | null;
  promotions?: BeProdPromotions | null;
} = {}): BeProdStatusItem {
  return {
    service_slug: overrides.slug ?? "svc",
    remote: overrides.remote === undefined ? mkRemote({}) : overrides.remote,
    promotions:
      overrides.promotions === undefined ? null : overrides.promotions,
  };
}

function mkRemote(
  overrides: Partial<BeProdStatusRemote>,
): BeProdStatusRemote {
  return {
    project: "svc",
    dir: "/opt/svc",
    current_version: "2026-08-03t1000",
    auto_migrate: false,
    migrate_mode: "off",
    last_migration: null,
    last_deploy: null,
    ...overrides,
  };
}

function mkMig(overrides: Partial<LastMigrationInfo> = {}): LastMigrationInfo {
  return {
    version: "2026-08-03t1000",
    for_current_version: true,
    at: "2026-08-03T10:00:00Z",
    ok: true,
    applied_apps: [],
    pending_after: {},
    error: null,
    ...overrides,
  };
}

function mkDeploy(
  overrides: Partial<BeProdLastDeploy> = {},
): BeProdLastDeploy {
  return {
    id: 1,
    project: "svc",
    dir: "/opt/svc",
    version: "2026-08-03t1000",
    recreate: "deploy",
    status: "success",
    requested_by: "damian@x",
    source_ip: "10.0.0.1",
    started_at: "2026-08-03T10:00:00Z",
    finished_at: "2026-08-03T10:01:00Z",
    error_message: null,
    created_at: "2026-08-03T10:00:00Z",
    ...overrides,
  };
}

test("computeTint · danger cuando el último deploy falló", () => {
  const item = mkItem({
    remote: mkRemote({ last_deploy: mkDeploy({ status: "failed" }) }),
  });
  assert.equal(computeTint(item), "danger");
});

test("computeTint · danger cuando la última migración falló", () => {
  const item = mkItem({
    remote: mkRemote({ last_migration: mkMig({ ok: false }) }),
  });
  assert.equal(computeTint(item), "danger");
});

test("computeTint · warning cuando el host remoto no responde", () => {
  const item = mkItem({ remote: null });
  assert.equal(computeTint(item), "warning");
});

test("computeTint · warning cuando la migración es de otra versión", () => {
  const item = mkItem({
    remote: mkRemote({
      last_migration: mkMig({ ok: true, for_current_version: false }),
    }),
  });
  assert.equal(computeTint(item), "warning");
});

test("computeTint · success cuando la promoción coincide con la versión corriendo", () => {
  const item = mkItem({
    remote: mkRemote({ current_version: "v1" }),
    promotions: {
      service_slug: "svc",
      last: {
        id: 1,
        service_slug: "svc",
        version: "v1",
        recreate: "deploy",
        status: "success",
        requested_by: { id: 1, name: "d", email: "d@x" },
        created_at: "2026-08-03T10:00:00Z",
        detail: null,
        migrations: null,
        remote_deploy_id: null,
      } as any,
      history: [],
    },
  });
  assert.equal(computeTint(item), "success");
});

test("computeTint · null cuando no hay señal saliente", () => {
  const item = mkItem();
  assert.equal(computeTint(item), null);
});

test("computeTint · danger gana sobre warning aun con host down", () => {
  // Un last_deploy: failed prende danger incluso si remote sigue vivo.
  const item = mkItem({
    remote: mkRemote({
      last_deploy: mkDeploy({ status: "failed" }),
      last_migration: mkMig({ ok: true, for_current_version: false }),
    }),
  });
  assert.equal(computeTint(item), "danger");
});
