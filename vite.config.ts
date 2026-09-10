import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import svgr from "vite-plugin-svgr";

// Panel de administración del MCP — build 100% local.
//
// El panel corre desconectado: todas las respuestas del API salen del mock en
// memoria (`src/mocks/`) y los dos WebSocket (`/ws`, `/ws/chat`) los sirven
// servidores mock del mismo módulo. Por eso acá NO hay:
//
//   - proxies de dev server (no hay backend al que proxear),
//   - aliases a submódulos (`@core` / `@auth` se eliminaron del proyecto),
//   - resolución de SERVICES ni generación de `config.js` runtime,
//   - ninguna URL de infraestructura real.
//
// Si en algún momento vuelve un backend, lo que hay que tocar es:
//   1. `src/api/managementClient.ts` — sacar el `adapter` del mock.
//   2. `src/lib/config.ts` — apuntar `MCP_API_BASE` a donde corresponda.
//   3. Este archivo — agregar el `server.proxy` que evite CORS en dev.
// Deploy: dos targets, cada uno con su propio `base`.
//   - GitHub Pages (project site) → https://edtripodi.github.io/mcp-panel-frontend/
//     Acá `base` NO puede ser "/": los assets con hash cuelgan del subpath del
//     repo y con base "/" darían 404.
//   - Vercel → dominio propio (root), donde SÍ tiene que ser "/". Vercel setea
//     `VERCEL=1` en el entorno de build, así que lo usamos para elegir.
export default defineConfig(() => {
  return {
    plugins: [svgr(), react()],
    base: process.env.VERCEL ? "/" : "/mcp-panel-frontend/",
    server: {
      port: 5173,
      host: true,
    },
    preview: {
      port: 4173,
      host: true,
    },
    build: {
      outDir: "dist",
      sourcemap: false,
    },
  };
});
