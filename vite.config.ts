import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// El panel se sirve desde nginx en https://mcp-admin.indetec.com.ar/
// (root). Si en algún futuro lo movemos a un sub-path tipo /admin-panel/,
// cambiar `base` acá y rebuildear.
//
// En prod, el nginx público proxy-pasea `/api/authentication/*` y
// `/api/management/*` a los backends. En `npm run dev` no hay nginx, así
// que replicamos ese proxy acá. Override por env var si querés apuntar
// a otro entorno (.env.development.local):
//   VITE_DEV_AUTH_TARGET=https://sbx-auth.boxito.com.ar
//   VITE_DEV_MGMT_TARGET=https://mcp-admin.indetec.com.ar
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const authTarget = env.VITE_DEV_AUTH_TARGET || "https://sbx-auth.boxito.com.ar";
  const mgmtTarget = env.VITE_DEV_MGMT_TARGET || "https://mcp-admin.indetec.com.ar";
  // El submódulo serviceAuth + core lee estos paths desde process.env.*, así
  // que Vite los reemplaza en build-time con `define`.
  //
  // ⚠ PATH_API_AUTH default = "" (mismo origin). El submódulo arma la URL
  // como `${PATH_API_AUTH}/api/authentication/...` — con string vacío queda
  // `/api/authentication/...` = mismo origin, y el proxy Vite (dev) / nginx
  // (prod) lo redirige al auth server. Setearlo con host absoluto
  // (https://sbx-auth.boxito.com.ar) rompe en dev con CORS y dispara loop
  // de redirect → canje fallido → redirect. Sólo override si sabés lo que
  // hacés (ej. despliegue sin proxy).
  const PATH_API_AUTH = env.VITE_PATH_API_AUTH ?? "";
  const PATH_FRONT_LOGIN =
    env.VITE_PATH_FRONT_LOGIN || "https://sbx-authapp.boxito.com.ar";
  const APP_NAME = env.VITE_APP_NAME || "mcp_admin";
  return {
    plugins: [react()],
    base: "/",
    resolve: {
      alias: {
        "@auth": path.resolve(__dirname, "src/modules/serviceAuth/src"),
        "@core": path.resolve(__dirname, "src/core"),
      },
    },
    define: {
      "process.env.PATH_API_AUTH": JSON.stringify(PATH_API_AUTH),
      "process.env.PATH_FRONT_LOGIN": JSON.stringify(PATH_FRONT_LOGIN),
      "process.env.APP_NAME": JSON.stringify(APP_NAME),
    },
    server: {
      port: 5173,
      host: true,
      proxy: {
        "/api/authentication": {
          target: authTarget,
          changeOrigin: true,
          secure: true,
        },
        "/api/management": {
          target: mgmtTarget,
          changeOrigin: true,
          secure: true,
        },
        // El brief del MCP vive en `/brief/...` (top-level, fuera de
        // `/api/`). Para que la página /catalog lo renderice en dev,
        // proxyeamos al mismo backend. En prod el nginx público debería
        // hacer lo mismo.
        "/brief": {
          target: mgmtTarget,
          changeOrigin: true,
          secure: true,
        },
      },
    },
    build: {
      outDir: "dist",
      sourcemap: false,
    },
  };
});
