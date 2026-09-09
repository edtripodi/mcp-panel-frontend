// Registry de imágenes, promoción a producción, builds de backend y deploys.
//
// Las operaciones remotas (mount en prod, deploy de backend) son asíncronas en
// el mundo real: acá se crean en estado `running`/`requested` y avanzan solas
// con un timer corto, para que el polling de la UI vea la transición.

import type {
  BeDeployRequest,
  BuildRequest,
  MountStep,
  ProdStatusItem,
  ProdStatusResponse,
  Promotion,
  RegistryDownloadsCatalogResponse,
  RegistryDownloadTokenResponse,
  RegistryMountsResponse,
  RegistryToken,
  RemoteMount,
} from "../../api/types";
import {
  CURRENT_DEV_ID,
  devById,
  frontendProjects,
  serviceSlugs,
  services,
} from "../data/catalog";
import {
  beDeploySeq,
  beDeploys,
  buildSeq,
  builds,
  deploysOf,
  mountSteps,
  promotionSeq,
  promotions,
  registryMounts,
  registryRepos,
  registryTokenSeq,
  registryTokens,
  remoteMountSeq,
  remoteMounts,
} from "../data/infra";
import { fakeSha } from "../data/rng";
import {
  badRequest,
  conflict,
  notFound,
  requireStr,
  withStatus,
  type MockRequest,
} from "../http";
import { route } from "../router";

/** Cuánto tarda una operación remota simulada en pasar a estado final. */
const REMOTE_SETTLE_MS = 6000;

// ---- Registry de imágenes -----------------------------------------------

route("GET /api/management/registry/repos", () => ({
  items: registryRepos,
  registry_reachable: true,
}));

route("GET /api/management/registry/mounts", (): RegistryMountsResponse => ({
  items: registryMounts,
  count: registryMounts.length,
}));

// ---- Descargas del registry (pull path) ----------------------------------

const DOWNLOAD_CATALOG = [
  {
    clave: "rpimaker",
    nombre: "RPI Maker",
    imagen: "rpimaker",
    repo: "tools_rpimaker",
    tag: "latest",
    descripcion: "Generador de imágenes RaspberryPi para el hook de sandbox.",
    notas: ["Requiere docker >= 24.", "Corré el pull desde la workstation, no desde el sandbox."],
  },
  {
    clave: "devkit",
    nombre: "Dev Toolkit",
    imagen: "devkit",
    repo: "tools_devkit",
    tag: "latest",
    descripcion: "CLI con los scripts internos (mcp_login, bp_to_registry, etc).",
  },
];

route("GET /api/management/registry/downloads", (): RegistryDownloadsCatalogResponse => ({
  items: DOWNLOAD_CATALOG,
  ttl_segundos: 900,
}));

route("POST /api/management/registry/downloads/:clave/token", (req: MockRequest): RegistryDownloadTokenResponse => {
  const item = DOWNLOAD_CATALOG.find((d) => d.clave === req.params.clave);
  if (!item) throw notFound(`No existe el descargable "${req.params.clave}".`);
  const token = `dl_${fakeSha().slice(0, 32)}`;
  const dev = devById(CURRENT_DEV_ID)!;
  return {
    token,
    expires_at: new Date(Date.now() + 900_000).toISOString(),
    pasos: [
      {
        titulo: "Login",
        comando: `echo "${token}" | docker login registry.local -u ${dev.email} --password-stdin`,
        sensible: true,
      },
      {
        titulo: "Pull",
        comando: `docker pull registry.local/${item.repo}:${item.tag}`,
        sensible: false,
      },
    ],
  };
});

// ---- Tokens de registry --------------------------------------------------

route("GET /api/management/registry/token", () => ({ items: registryTokens }));

route("POST /api/management/registry/token", (req: MockRequest) => {
  const label = typeof req.body.label === "string" ? req.body.label : null;
  const token: RegistryToken = {
    id: registryTokenSeq(),
    label,
    revoked: false,
    created_at: new Date().toISOString(),
    last_used_at: null,
  };
  registryTokens.unshift(token);

  // El secreto plano viaja UNA sola vez, igual que en el BE real.
  const plain = `rt_local_${Math.random().toString(36).slice(2, 10)}${Math.random()
    .toString(36)
    .slice(2, 10)}`;

  return withStatus(201, {
    token: plain,
    label,
    id: token.id,
    usage: `docker login registry.local -u ${devById(CURRENT_DEV_ID)?.email ?? "dev"} -p ${plain}`,
  });
});

route("DELETE /api/management/registry/token/:id", (req: MockRequest) => {
  const id = Number(req.params.id);
  const token = registryTokens.find((t) => t.id === id);
  if (!token) throw notFound(`No existe el token #${id}.`);
  token.revoked = true;
  return { revoked: true, id };
});

// ---- Mount manual en el sandbox FE --------------------------------------

route("POST /api/management/registry/mount", (req: MockRequest) => {
  const repo = requireStr(req, "repo");
  const tag = requireStr(req, "tag");

  const item = registryRepos.find((r) => r.repos.some((x) => x.repo === repo));
  if (!item) throw notFound(`No existe el repo "${repo}" en el registry.`);
  const repoEntry = item.repos.find((x) => x.repo === repo)!;
  if (!repoEntry.images.some((im) => im.tag === tag)) {
    throw notFound(`El repo "${repo}" no tiene el tag "${tag}".`);
  }

  // Idempotente por image-id: montar el tag que ya corre no hace nada.
  const isNewest = repoEntry.images[0]?.tag === tag;

  return withStatus(202, {
    request_id: remoteMountSeq(),
    fp_slug: item.fp_slug,
    repo,
    tag,
    status: isNewest ? "ignored_same_digest" : "pending",
    trigger: "manual",
  });
});

// ---- Producción: estado y promociones ------------------------------------

route("GET /api/management/registry/prod-status", (): ProdStatusResponse => {
  const items: ProdStatusItem[] = frontendProjects.map((fp) => {
    const history = promotions.get(fp.slug) ?? [];
    const last = history[0] ?? null;
    const lastRemote = last?.remote_mount_id
      ? remoteMounts.get(last.remote_mount_id) ?? null
      : null;

    return {
      fp_slug: fp.slug,
      remote: lastRemote
        ? {
            fp_slug: fp.slug,
            image_repo: `${fp.slug}_web`,
            container_name: fp.slug,
            host_port: lastRemote.host_port,
            domain: `${fp.slug}.local`,
            exists: true,
            running: lastRemote.status !== "failed",
            current_image: lastRemote.image_ref,
            current_tag: lastRemote.tag,
            started_at: lastRemote.started_at,
            health: lastRemote.status === "success" ? "healthy" : null,
            last_mount: lastRemote,
          }
        : null,
      promotions: { fp_slug: fp.slug, last, history },
    };
  });

  return { items, remote_reachable: true, remote_error: null };
});

function makeSteps(mountId: number): MountStep[] {
  const names: MountStep["name"][] = [
    "docker pull",
    "docker rm -f (old)",
    "docker run (new)",
  ];
  const now = Date.now();
  return names.map((name, i) => ({
    id: mountId * 10 + i,
    mount_id: mountId,
    seq: i + 1,
    name,
    command: `${name} ${i === 0 ? "registry.local/image:tag" : "container"}`,
    status: "pending",
    exit_code: null,
    started_at: new Date(now + i * 1500).toISOString(),
    finished_at: null,
    stdout_path: `/var/log/mounts/${mountId}/${i + 1}.out`,
    stderr_path: `/var/log/mounts/${mountId}/${i + 1}.err`,
    stdout_bytes: 0,
    stderr_bytes: 0,
  }));
}

route("POST /api/management/registry/prod-mount", (req: MockRequest) => {
  const repo = requireStr(req, "repo");
  const tag = requireStr(req, "tag");

  const item = registryRepos.find((r) => r.repos.some((x) => x.repo === repo));
  if (!item) throw notFound(`No existe el repo "${repo}" en el registry.`);

  const dev = devById(CURRENT_DEV_ID)!;
  const now = new Date().toISOString();

  const remoteMount: RemoteMount = {
    id: remoteMountSeq(),
    fp_slug: item.fp_slug,
    image_repo: repo,
    tag,
    image_ref: `registry.local/${repo}:${tag}`,
    container_name: item.fp_slug,
    host_port: 8080,
    sbx: "false",
    status: "running",
    requested_by: dev.email,
    source_ip: "127.0.0.1",
    started_at: now,
    finished_at: null,
    error_message: null,
    created_at: now,
  };
  remoteMounts.set(remoteMount.id, remoteMount);
  mountSteps.set(remoteMount.id, makeSteps(remoteMount.id));

  const promotion: Promotion = {
    id: promotionSeq(),
    fp_slug: item.fp_slug,
    repo,
    tag,
    status: "requested",
    detail: null,
    remote_mount_id: remoteMount.id,
    last_event_id: null,
    requested_by: { id: dev.id, name: dev.name, email: dev.email },
    created_at: now,
  };
  const history = promotions.get(item.fp_slug) ?? [];
  history.unshift(promotion);
  promotions.set(item.fp_slug, history);

  // La operación remota "termina" sola unos segundos después, así el polling
  // de la UI ve la transición running → success.
  settleRemoteMount(remoteMount.id, promotion);

  return withStatus(202, {
    ...promotion,
    remote: { accepted: true, mount_id: remoteMount.id },
  });
});

function settleRemoteMount(mountId: number, promotion: Promotion): void {
  setTimeout(() => {
    const mount = remoteMounts.get(mountId);
    if (!mount) return;
    mount.status = "success";
    mount.finished_at = new Date().toISOString();
    promotion.status = "success";
    promotion.last_event_id = `evt_local_${mountId}`;

    const steps = mountSteps.get(mountId) ?? [];
    for (const step of steps) {
      step.status = "success";
      step.exit_code = 0;
      step.finished_at = new Date().toISOString();
      step.stdout_bytes = 1024 + step.seq * 200;
    }
  }, REMOTE_SETTLE_MS);
}

route("GET /api/management/registry/prod-mount/:id", (req: MockRequest) => {
  const id = Number(req.params.id);
  const mount = remoteMounts.get(id);
  if (!mount) throw notFound(`No existe el mount remoto #${id}.`);

  let steps = mountSteps.get(id);
  if (!steps) {
    // Mounts del seed: se materializan los steps la primera vez que se piden,
    // ya en estado final.
    steps = makeSteps(id).map((s) => ({
      ...s,
      status: mount.status === "failed" && s.seq === 1 ? "failed" : "success",
      exit_code: mount.status === "failed" && s.seq === 1 ? 1 : 0,
      finished_at: mount.finished_at,
      stdout_bytes: 800 + s.seq * 120,
      stderr_bytes: mount.status === "failed" && s.seq === 1 ? 340 : 0,
    }));
    mountSteps.set(id, steps);
  }

  return { mount, steps };
});

// ---- Builds de backend ---------------------------------------------------

route("GET /api/management/services/builds", () => {
  const items = serviceSlugs.map((slug) => {
    const history = (builds.get(slug) ?? [])
      .slice()
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    return { service_slug: slug, last: history[0] ?? null, history };
  });
  return { items, count: items.length };
});

route("POST /api/management/services/:slug/build", (req: MockRequest) => {
  const slug = req.params.slug;
  if (!services.some((s) => s.slug === slug)) {
    throw notFound(`No existe el service "${slug}".`);
  }

  const gitRef = typeof req.body.git_ref === "string" && req.body.git_ref
    ? req.body.git_ref
    : "latest";

  const request: BuildRequest = {
    id: buildSeq(),
    service_slug: slug,
    git_ref: gitRef,
    status: "pending",
    detail: null,
    result: null,
    requested_by: (() => {
      const dev = devById(CURRENT_DEV_ID)!;
      return { id: dev.id, name: dev.name, email: dev.email };
    })(),
    created_at: new Date().toISOString(),
  };
  const history = builds.get(slug) ?? [];
  history.unshift(request);
  builds.set(slug, history);

  // Avanza sola: pending → running → success, para que el polling la vea.
  setTimeout(() => {
    request.status = "running";
  }, 2000);
  setTimeout(() => {
    const d = new Date();
    const version = `${d.toISOString().slice(0, 10)}t${String(d.getUTCHours()).padStart(2, "0")}${String(d.getUTCMinutes()).padStart(2, "0")}`;
    request.status = "success";
    request.result = {
      version,
      sha: Math.random().toString(16).slice(2).padEnd(40, "0").slice(0, 40),
      components: ["gunicorn", "celery_worker", "daphne"].map((c) => ({
        service: c,
        status: "pushed",
        tag: version,
        pruned: [`${slug}_${c}:previous`],
      })),
    };
  }, REMOTE_SETTLE_MS);

  return withStatus(202, { id: request.id, status: "pending" });
});

route("GET /api/management/services/:slug/build/:requestId", (req: MockRequest) => {
  const slug = req.params.slug;
  const id = Number(req.params.requestId);
  const request = (builds.get(slug) ?? []).find((b) => b.id === id);
  if (!request) throw notFound(`No existe el build #${id} de "${slug}".`);
  return request;
});

// ---- Deploys de backend a producción ------------------------------------

route("GET /api/management/services/deploys", () => ({
  items: serviceSlugs.map((slug) => {
    const history = deploysOf(slug)
      .slice()
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    return { service_slug: slug, last: history[0] ?? null, history };
  }),
}));

route("POST /api/management/services/:slug/deploy", (req: MockRequest) => {
  const slug = req.params.slug;
  const service = services.find((s) => s.slug === slug);
  if (!service) throw notFound(`No existe el service "${slug}".`);

  const version = requireStr(req, "version");
  const known = (builds.get(slug) ?? []).some((b) => b.result?.version === version);
  if (!known) {
    throw badRequest(
      "unknown_version",
      `La versión "${version}" no corresponde a ningún build registrado de ${slug}.`,
    );
  }

  const dev = devById(CURRENT_DEV_ID)!;
  const remoteId = 500 + Math.floor(Math.random() * 400);
  const request: BeDeployRequest = {
    id: beDeploySeq(),
    service_slug: slug,
    project: service.name,
    version,
    status: "requested",
    remote_deploy_id: remoteId,
    last_event_id: null,
    detail: null,
    requested_by: { id: dev.id, name: dev.name, email: dev.email },
    created_at: new Date().toISOString(),
  };
  const history = beDeploys.get(slug) ?? [];
  history.unshift(request);
  beDeploys.set(slug, history);

  setTimeout(() => {
    request.status = "running";
  }, 2000);
  setTimeout(() => {
    request.status = "success";
    request.last_event_id = `evt_local_${request.id}`;
  }, REMOTE_SETTLE_MS);

  return withStatus(202, {
    ...request,
    remote: { accepted: true, reason: null, deploy_id: remoteId },
  });
});

route("GET /api/management/services/:slug/deploy/:remoteId", (req: MockRequest) => {
  const slug = req.params.slug;
  const remoteId = Number(req.params.remoteId);
  const deploy = deploysOf(slug).find((d) => d.remote_deploy_id === remoteId);
  if (!deploy) throw notFound(`No existe el deploy remoto #${remoteId} de "${slug}".`);

  const finished = deploy.status === "success" || deploy.status === "failed";
  const stepStatus = (seq: number): string => {
    if (deploy.status === "requested") return "pending";
    if (deploy.status === "running") return seq === 1 ? "running" : "pending";
    if (deploy.status === "failed") return seq === 1 ? "success" : "failed";
    return "success";
  };

  return {
    deploy,
    steps: ["compose pull", "compose up -d", "image prune"].map((name, i) => ({
      name,
      status: stepStatus(i + 1),
      exit_code: finished ? (deploy.status === "failed" && i > 0 ? 1 : 0) : null,
      started_at: deploy.created_at,
      finished_at: finished ? new Date().toISOString() : null,
      output: finished
        ? `${name}: ${deploy.status === "failed" && i > 0 ? "error" : "ok"}`
        : null,
    })),
  };
});

// El webhook de deploy: el panel no lo llama, pero la ruta existe para que un
// POST manual desde la consola no explote con "sin handler".
route("POST /api/deploy/events", () => ({ received: true }));
