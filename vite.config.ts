import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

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
  return {
    plugins: [react()],
    base: "/",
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
