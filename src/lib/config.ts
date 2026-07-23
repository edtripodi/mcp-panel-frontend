// URLs del ecosistema.
//
// Las bases de auth (auth server + login front) viven en `<root>/config/env.js`
// (SERVICES) y las resuelve `@core/config/env` (ENV.PATH_API_AUTH /
// ENV.PATH_FRONT_LOGIN). En web prod, `dist/config.js` mantiene ambos entornos
// y el entrypoint Docker reescribe `ACTIVE` según `-e SBX=true|false`.
//
// Este módulo mantiene solo la config específica del panel (management REST
// + WS del chat IA). El acceso al access token vive en `src/auth/token.ts`.
//
// - MCP_API_BASE: vacío = mismo origin (nginx público proxea /api/management/*
//   al MCP). Cuando se mueva a runtime-switch, agregar `PATH_API_MCP` al
//   AppEnv del submódulo core y al SERVICES de `config/env.js`.
// - CHAT_WS_URL: WSS del supervisor del chat IA. Vacío = derivar del origin
//   actual (`wss://<panel-host>/ws/chat`) — depende del `location /ws/chat`
//   en nginx público. En desarrollo se puede overridear con
//   `VITE_CHAT_WS_URL=ws://localhost:8770/ws/chat` para hitear el supervisor
//   directo sin proxy.
// - MCP_WS_URL: bus de eventos general del MCP (hoy: live tail de logs, con
//   Vector como único productor). Mismo criterio que CHAT_WS_URL: vacío =
//   derivar del origin (`wss://<panel-host>/ws`), override con
//   `VITE_MCP_WS_URL`. A diferencia de `/ws/chat`, el bus todavía NO está
//   publicado en el host público: el upgrade a `wss://<panel-host>/ws` muere
//   con 404 `Not Found` de la app (re-verificado 2026-07-23; ya no es el
//   fallback del SPA) y el cliente degrada a `unavailable` (sólo histórico).
//   Cuando el upstream exponga `/ws` se enciende solo, sin cambio de código.
export const MCP_API_BASE = "";

export const CHAT_WS_URL: string = (() => {
  const override = import.meta.env.VITE_CHAT_WS_URL as string | undefined;
  if (override && override.length > 0) return override;
  if (typeof window === "undefined") return "";
  const proto = window.location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${window.location.host}/ws/chat`;
})();

export const MCP_WS_URL: string = (() => {
  const override = import.meta.env.VITE_MCP_WS_URL as string | undefined;
  if (override && override.length > 0) return override;
  if (typeof window === "undefined") return "";
  const proto = window.location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${window.location.host}/ws`;
})();
