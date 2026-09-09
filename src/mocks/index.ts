// Modo MOCK del panel — punto de entrada único.
//
// Importar este módulo registra todas las rutas del API en memoria y expone
// el adapter que reemplaza el transporte HTTP de la instancia `mcp`. El panel
// queda 100% local: ninguna request sale a la red, ni REST ni WebSocket.
//
// ## Cómo está armado
//
// - `data/`     — dataset semilla determinista (devs, plans, jobs, mounts…).
//                 Se genera una vez al cargar el módulo y vive en memoria.
// - `handlers/` — un archivo por dominio; cada uno registra sus rutas con
//                 `route("GET /api/management/…", handler)`.
// - `router.ts` — matching de paths por orden de registro.
// - `adapter.ts`— adapter de axios que ata todo lo anterior.
// - `ws/`       — servidores mock del bus de logs y del chat IA.
//
// ## Cómo agregar un endpoint
//
// 1. Buscá el handler del dominio en `handlers/` (o creá uno nuevo y sumalo
//    a la lista de imports de abajo — el orden importa: las rutas literales
//    tienen que registrarse antes que las paramétricas que compitan).
// 2. Agregá `route("<MÉTODO> <path>", (req) => …)`.
// 3. Si necesitás datos nuevos, sumalos al archivo de `data/` correspondiente.
//
// Si el panel pega a una ruta sin handler, el adapter lo avisa por consola con
// el método y el path exactos, y devuelve un 404 estructurado en vez de colgar.
//
// ## Qué NO es
//
// El estado vive en memoria: se pierde al recargar la página y el dataset
// vuelve a la semilla. Las mutations sí escriben de verdad mientras dura la
// sesión, así que crear, editar y borrar se reflejan en los listados.

import { mockAdapter } from "./adapter";
import { listRoutes, routeCount } from "./router";

// El orden de estos imports fija el orden de registro de las rutas. Los
// dominios con rutas literales que compiten con paramétricas de otro dominio
// (`/services/mounts` vs `/services/:slug/…`) van primero.
import "./handlers/identity";
import "./handlers/catalog";
import "./handlers/plans";
import "./handlers/people";
import "./handlers/work";
import "./handlers/pipeline";
import "./handlers/pipelineCost";
import "./handlers/metrics";
import "./handlers/sandbox";
import "./handlers/registry";
import "./handlers/beOps";
import "./handlers/hostTokens";
import "./handlers/logs";
import "./handlers/chat";

let announced = false;

/** Adapter listo para pasarle a `axios.create({ adapter })`. */
export function getMockAdapter() {
  if (!announced) {
    announced = true;
    console.info(
      `%c[mock-api]%c modo local activo — ${routeCount()} rutas registradas, sin tráfico de red.`,
      "color:#7c3aed;font-weight:bold",
      "color:inherit",
    );
  }
  return mockAdapter;
}

/** Utilidad de diagnóstico: `window.__mockRoutes()` lista todo lo registrado. */
export function installMockDiagnostics(): void {
  (window as unknown as Record<string, unknown>).__mockRoutes = listRoutes;
}

export { mockAdapter };
