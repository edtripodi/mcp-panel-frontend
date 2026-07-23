import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import svgr from "vite-plugin-svgr";
import path from "node:path";
import {
  resolveConfig,
  buildDefine,
  buildProxy,
  buildRuntimeEnvs,
} from "./src/core/config/resolve.js";
import { runtimeConfigPlugin } from "./src/core/config/runtimeConfigPlugin.js";

// El panel se sirve desde nginx en https://mcp-admin.indetec.com.ar/ (root). Si
// en algún futuro lo movemos a un sub-path tipo /admin-panel/, cambiar `base`
// acá y rebuildear.
//
// Web prod → una sola imagen; el switch sbx/prod lo hace el entrypoint Docker
//            reescribiendo `ACTIVE` en /config.js (window.__ENV__).
// Dev      → BUILD_ENV con rutas relativas del devProxy (evita CORS); el dev
//            server proxea a sbx/prod según el flag --sbx.
// Ver src/core/docker/README.md §8 y §9.
//
// El MCP Context Server (/api/management/* + /brief) NO vive en SERVICES: se
// accede same-origin vía MCP_API_BASE="" (src/lib/config.ts), y en dev su proxy
// está definido manualmente abajo. Cuando se mueva a runtime-switch, sumarlo a
// config/env.js y al AppEnv del submódulo core.
export default defineConfig(async ({ mode }) => {
  const projectRoot = __dirname;

  // `sbx` desde CLI (npm run dev --sbx=true). En dev default true (apuntamos a
  // sbx-auth); en build default false. Fija: (a) qué proxy usa el dev server y
  // (b) qué entorno queda como `ACTIVE` inicial en /config.js.
  const sbxRaw = process.env.npm_config_sbx;
  const sbx = sbxRaw !== undefined ? sbxRaw === "true" : mode === "development";
  const APP_NAME = process.env.VITE_APP_NAME || "mcp_admin";

  // SERVICES: override en <root>/config/env.js (gana). De ese objeto único se
  // derivan: define (bundle), proxy (dev server) y buildRuntimeEnvs (config.js).
  const SERVICES = await resolveConfig(projectRoot);
  const defineEnv = buildDefine(SERVICES, mode, sbx);
  const proxyEnv = buildProxy(SERVICES, sbx);

  // Target dev del MCP Context Server (mgmt REST + brief). No es switcheable
  // por env todavía (el nginx público resuelve a qué backend proxear en prod).
  const mgmtTarget =
    process.env.VITE_DEV_MGMT_TARGET || "https://mcp-admin.indetec.com.ar";

  // Target del bus WS (`/ws`). Va aparte del REST a propósito: el nginx
  // público NO tiene `location /ws` todavía (verificado 2026-07-23: el
  // handshake vuelve 200 text/html del SPA, mientras `/ws/chat` sí da 101),
  // así que apuntarlo al host público no sirve. El MCP sirve `/ws` desde la
  // misma app que `/api/management/*`, en el puerto 8765 del host.
  //
  // Para tener live tail en localhost: abrí un túnel al MCP
  //   ssh -N -L 8765:localhost:8765 <user>@<host-del-mcp>
  // y corré con `VITE_DEV_WS_TARGET=http://localhost:8765 npm run dev`.
  // Cuando infra agregue el `location /ws` al nginx público, borrás la env
  // var y el default vuelve a alcanzar.
  const wsTarget = process.env.VITE_DEV_WS_TARGET || mgmtTarget;

  console.log("🔧 MODO:", mode, "· SBX:", sbx);

  return {
    plugins: [
      svgr(),
      react(),
      // Web prod: emite dist/config.js con AMBOS entornos e inyecta el <script>
      // en head-prepend. En dev no aporta nada — el bundle usa BUILD_ENV — pero
      // no molesta: el hook `apply: "build"` lo desactiva.
      runtimeConfigPlugin({
        envs: buildRuntimeEnvs(SERVICES),
        active: sbx ? "sbx" : "prod",
      }),
    ],
    base: "/",
    resolve: {
      alias: {
        "@auth": path.resolve(projectRoot, "src/modules/serviceAuth/src"),
        "@core": path.resolve(projectRoot, "src/core"),
      },
    },
    define: {
      ...defineEnv,
      "process.env.SBX": JSON.stringify(sbx),
      "process.env.APP_NAME": JSON.stringify(APP_NAME),
    },
    server: {
      port: 5173,
      host: true,
      proxy: {
        ...proxyEnv,
        // MCP mgmt + brief: proxies manuales hasta que MCP entre a SERVICES.
        "/api/management": {
          target: mgmtTarget,
          changeOrigin: true,
          secure: true,
        },
        "/brief": {
          target: mgmtTarget,
          changeOrigin: true,
          secure: true,
        },
        // Bus WS del MCP (live tail de logs). `ws: true` hace el upgrade;
        // con target https el proxy negocia wss. Ver `wsTarget` arriba: por
        // default apunta al host público, que todavía no rutea `/ws`.
        //
        // El chat va aparte porque su upstream es otro (el supervisor del
        // host, `:8770`): si `/ws` se lo comiera por prefijo, apuntar el bus
        // a un túnel rompería el chat de paso.
        "/ws/chat": {
          target: mgmtTarget,
          changeOrigin: true,
          secure: true,
          ws: true,
        },
        "/ws": {
          target: wsTarget,
          changeOrigin: true,
          secure: wsTarget.startsWith("https"),
          ws: true,
        },
      },
    },
    build: {
      outDir: "dist",
      sourcemap: false,
    },
  };
});
